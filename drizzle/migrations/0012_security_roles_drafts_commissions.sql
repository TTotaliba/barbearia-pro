-- Initial platform-admin bootstrap is no longer publicly callable after provisioning.
REVOKE EXECUTE ON FUNCTION public.claim_platform_admin() FROM public, anon, authenticated;

-- Removed members no longer expose their profiles through the direct table read path.
CREATE OR REPLACE FUNCTION public.can_read_staff_profile(_profile uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _profile = auth.uid()
    OR public.is_platform_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.memberships m
      WHERE m.user_id = _profile
        AND m.active
        AND public.has_shop_role(auth.uid(), m.barbershop_id, 'owner')
    )
$$;
REVOKE EXECUTE ON FUNCTION public.can_read_staff_profile(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_read_staff_profile(uuid) TO authenticated, service_role;

-- Drafts and site settings are owner/admin-only. Members get only the agenda timezone.
DROP POLICY IF EXISTS "settings read" ON public.barbershop_settings;
CREATE POLICY "settings read" ON public.barbershop_settings FOR SELECT TO authenticated
  USING (public.has_shop_role(auth.uid(), barbershop_id, 'owner') OR public.is_platform_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.shop_timezone(_shop uuid)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tz text;
BEGIN
  IF NOT (public.is_member(auth.uid(), _shop) OR public.is_platform_admin(auth.uid())) THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;
  SELECT coalesce(timezone, 'America/Sao_Paulo') INTO v_tz
  FROM public.barbershop_settings WHERE barbershop_id = _shop;
  RETURN coalesce(v_tz, 'America/Sao_Paulo');
END;
$$;
REVOKE EXECUTE ON FUNCTION public.shop_timezone(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.shop_timezone(uuid) TO authenticated, service_role;

-- Finance permission grants entry access, not authority over commission rules.
DROP POLICY IF EXISTS "commission rules write" ON public.commission_rules;
CREATE POLICY "commission rules write" ON public.commission_rules FOR ALL TO authenticated
  USING (public.has_shop_role(auth.uid(), barbershop_id, 'owner'))
  WITH CHECK (public.has_shop_role(auth.uid(), barbershop_id, 'owner'));

-- Only the shop owner can register commission payouts.
CREATE OR REPLACE FUNCTION public.pay_commissions(_shop uuid, _ids uuid[], _method payment_method, _date date DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_member uuid; v_total numeric; v_count int; v_name text; cat uuid; v_id uuid; v_tz text;
BEGIN
  IF NOT public.has_shop_role(auth.uid(), _shop, 'owner') THEN
    RAISE EXCEPTION 'Apenas o dono da barbearia pode repassar comissões.';
  END IF;
  IF _method IS NULL THEN RAISE EXCEPTION 'Informe a forma de pagamento.'; END IF;
  PERFORM 1 FROM commissions WHERE id = any(_ids) FOR UPDATE;
  SELECT count(*), sum(amount) INTO v_count, v_total FROM commissions
    WHERE id = any(_ids) AND barbershop_id=_shop AND status='pending';
  IF v_count = 0 OR v_count <> coalesce(array_length(_ids,1),0) THEN
    RAISE EXCEPTION 'Selecione apenas comissões pendentes desta barbearia.';
  END IF;
  IF (SELECT count(distinct membership_id) FROM commissions WHERE id = any(_ids)) > 1 THEN
    RAISE EXCEPTION 'Repasse um profissional por vez.';
  END IF;
  SELECT membership_id INTO v_member FROM commissions WHERE id = _ids[1];
  SELECT coalesce(p.full_name,'Profissional') INTO v_name FROM memberships m LEFT JOIN profiles p ON p.id=m.user_id WHERE m.id=v_member;
  SELECT id INTO cat FROM financial_categories WHERE barbershop_id=_shop AND type='expense' AND name='Salários e comissões';
  SELECT coalesce(timezone,'America/Sao_Paulo') INTO v_tz FROM barbershop_settings WHERE barbershop_id=_shop;
  INSERT INTO financial_entries(barbershop_id, type, description, amount, category_id, entry_date, payment_method, status)
  VALUES (_shop, 'expense', format('Repasse de comissões — %s (%s atend.)', v_name, v_count), v_total, cat,
    coalesce(_date, (now() at time zone coalesce(v_tz,'America/Sao_Paulo'))::date), _method, 'paid')
  RETURNING id INTO v_id;
  UPDATE commissions SET status='paid', paid_at=now(), payout_entry_id=v_id WHERE id = any(_ids);
  RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.pay_commissions(uuid, uuid[], payment_method, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.pay_commissions(uuid, uuid[], payment_method, date) TO authenticated, service_role;

-- A finance delegate can confirm the listed price; custom amounts require the owner.
CREATE OR REPLACE FUNCTION public.staff_register_payment(_appointment uuid, _method payment_method, _amount numeric DEFAULT NULL, _date date DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a appointments; e financial_entries; cat uuid; v_tz text; v_amount numeric; v_date date; v_id uuid;
BEGIN
  SELECT * INTO a FROM appointments WHERE id=_appointment FOR UPDATE;
  IF a.id IS NULL OR NOT public.can_manage_finance(a.barbershop_id) THEN
    RAISE EXCEPTION 'Sem permissão para registrar pagamentos.';
  END IF;
  IF a.status <> 'completed' THEN RAISE EXCEPTION 'Conclua o atendimento antes de registrar o pagamento.'; END IF;
  IF _method IS NULL THEN RAISE EXCEPTION 'Informe a forma de pagamento.'; END IF;
  IF _amount IS NOT NULL AND _amount IS DISTINCT FROM a.price_cents/100.0
     AND NOT public.has_shop_role(auth.uid(), a.barbershop_id, 'owner') THEN
    RAISE EXCEPTION 'Apenas o dono pode registrar um valor diferente do preço do serviço.';
  END IF;
  v_amount := coalesce(_amount, a.price_cents/100.0);
  IF v_amount <= 0 THEN RAISE EXCEPTION 'Valor inválido.'; END IF;
  SELECT coalesce(timezone,'America/Sao_Paulo') INTO v_tz FROM barbershop_settings WHERE barbershop_id=a.barbershop_id;
  v_date := coalesce(_date, (now() at time zone coalesce(v_tz,'America/Sao_Paulo'))::date);
  SELECT * INTO e FROM financial_entries WHERE appointment_id=a.id AND status<>'cancelled' FOR UPDATE;
  IF e.id IS NOT NULL THEN
    IF e.status='paid' THEN RAISE EXCEPTION 'Este atendimento já está pago.'; END IF;
    UPDATE financial_entries SET status='paid', payment_method=_method, amount=v_amount, entry_date=v_date WHERE id=e.id;
    RETURN e.id;
  END IF;
  SELECT id INTO cat FROM financial_categories WHERE barbershop_id=a.barbershop_id AND type='income' AND name='Serviços';
  INSERT INTO financial_entries(barbershop_id, type, description, amount, category_id, entry_date, payment_method, status, appointment_id)
  VALUES (a.barbershop_id, 'income', concat_ws(' — ', coalesce(a.service_name,'Atendimento'), a.client_name), v_amount, cat, v_date, _method, 'paid', a.id)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.staff_register_payment(uuid, payment_method, numeric, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.staff_register_payment(uuid, payment_method, numeric, date) TO authenticated, service_role;

-- Percentage commissions honor discounts but cannot use an amount above the service price.
CREATE OR REPLACE FUNCTION public._sync_commission(_appointment uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a appointments; e financial_entries; c commissions; r commission_rules; scope text; amt numeric; v_base numeric;
BEGIN
  IF _appointment IS NULL THEN RETURN; END IF;
  SELECT * INTO a FROM appointments WHERE id=_appointment;
  IF a.id IS NULL THEN RETURN; END IF;
  SELECT * INTO e FROM financial_entries WHERE appointment_id=a.id AND type='income' AND status='paid' LIMIT 1;
  SELECT * INTO c FROM commissions WHERE appointment_id=a.id AND status<>'cancelled' LIMIT 1;

  IF a.status='completed' AND e.id IS NOT NULL THEN
    IF c.id IS NOT NULL THEN RETURN; END IF;
    v_base := least(e.amount, a.price_cents/100.0);
    SELECT * INTO r FROM commission_rules WHERE barbershop_id=a.barbershop_id AND membership_id=a.barber_id AND service_id=a.service_id;
    scope := 'Barbeiro + serviço';
    IF r.id IS NULL THEN SELECT * INTO r FROM commission_rules WHERE barbershop_id=a.barbershop_id AND membership_id IS NULL AND service_id=a.service_id; scope := 'Serviço'; END IF;
    IF r.id IS NULL THEN SELECT * INTO r FROM commission_rules WHERE barbershop_id=a.barbershop_id AND membership_id=a.barber_id AND service_id IS NULL; scope := 'Barbeiro'; END IF;
    IF r.id IS NULL THEN SELECT * INTO r FROM commission_rules WHERE barbershop_id=a.barbershop_id AND membership_id IS NULL AND service_id IS NULL; scope := 'Geral'; END IF;
    IF r.id IS NULL THEN scope := 'Sem regra'; amt := 0;
    ELSIF r.kind='percent' THEN amt := round(v_base * r.value / 100, 2);
    ELSE amt := r.value; END IF;
    INSERT INTO commissions(barbershop_id, appointment_id, membership_id, income_entry_id, service_price, base_amount,
      rule_kind, rule_value, rule_scope, amount, amount_cents, rate, ref_date, status)
    VALUES (a.barbershop_id, a.id, a.barber_id, e.id, a.price_cents/100.0, v_base,
      r.kind, r.value, scope, amt, round(amt*100)::int, CASE WHEN r.kind='percent' THEN r.value ELSE 0 END, e.entry_date,
      CASE WHEN amt = 0 THEN 'paid'::commission_status ELSE 'pending' END);
  ELSIF c.id IS NOT NULL THEN
    IF c.status='paid' AND c.amount > 0 THEN
      RAISE EXCEPTION 'A comissão deste atendimento já foi repassada ao profissional. Estorne o repasse antes.';
    END IF;
    UPDATE commissions SET status='cancelled', cancelled_at=now() WHERE id=c.id;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public._sync_commission(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._sync_commission(uuid) TO service_role;
