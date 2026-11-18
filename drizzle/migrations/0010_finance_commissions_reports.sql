CREATE TYPE public.commission_kind AS ENUM ('percent','fixed');
CREATE TYPE public.commission_status AS ENUM ('pending','paid','cancelled');

-- Rules ------------------------------------------------------------------
CREATE TABLE public.commission_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id uuid NOT NULL REFERENCES public.barbershops(id) ON DELETE CASCADE,
  membership_id uuid REFERENCES public.memberships(id) ON DELETE CASCADE,
  service_id uuid REFERENCES public.services(id) ON DELETE CASCADE,
  kind public.commission_kind NOT NULL DEFAULT 'percent',
  value numeric(12,2) NOT NULL CHECK (value >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kind <> 'percent' OR value <= 100)
);
CREATE UNIQUE INDEX commission_rules_scope_uniq ON public.commission_rules
  (barbershop_id, coalesce(membership_id, '00000000-0000-0000-0000-000000000000'::uuid), coalesce(service_id, '00000000-0000-0000-0000-000000000000'::uuid));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.commission_rules TO authenticated;
GRANT ALL ON public.commission_rules TO service_role;
ALTER TABLE public.commission_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "commission rules read" ON public.commission_rules FOR SELECT TO authenticated
  USING (public.can_manage_finance(barbershop_id) OR public.is_platform_admin(auth.uid()));
CREATE POLICY "commission rules write" ON public.commission_rules FOR ALL TO authenticated
  USING (public.can_manage_finance(barbershop_id)) WITH CHECK (public.can_manage_finance(barbershop_id));

CREATE OR REPLACE FUNCTION public.commission_rule_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  if tg_op = 'UPDATE' then new.barbershop_id := old.barbershop_id; end if;
  new.updated_at := now();
  if new.membership_id is not null and not exists(select 1 from memberships where id=new.membership_id and barbershop_id=new.barbershop_id) then
    raise exception 'Cross-tenant reference not allowed'; end if;
  if new.service_id is not null and not exists(select 1 from services where id=new.service_id and barbershop_id=new.barbershop_id) then
    raise exception 'Cross-tenant reference not allowed'; end if;
  return new;
end $$;
CREATE TRIGGER commission_rule_guard BEFORE INSERT OR UPDATE ON public.commission_rules
  FOR EACH ROW EXECUTE FUNCTION public.commission_rule_guard();

-- Commissions: snapshot + lifecycle ---------------------------------------
ALTER TABLE public.commissions
  ADD COLUMN status public.commission_status NOT NULL DEFAULT 'pending',
  ADD COLUMN income_entry_id uuid REFERENCES public.financial_entries(id) ON DELETE SET NULL,
  ADD COLUMN payout_entry_id uuid REFERENCES public.financial_entries(id) ON DELETE SET NULL,
  ADD COLUMN service_price numeric(12,2),
  ADD COLUMN base_amount numeric(12,2),
  ADD COLUMN rule_kind public.commission_kind,
  ADD COLUMN rule_value numeric(12,2),
  ADD COLUMN rule_scope text,
  ADD COLUMN amount numeric(12,2),
  ADD COLUMN ref_date date,
  ADD COLUMN paid_at timestamptz,
  ADD COLUMN cancelled_at timestamptz;
ALTER TABLE public.commissions ALTER COLUMN rate SET DEFAULT 0, ALTER COLUMN amount_cents SET DEFAULT 0;
COMMENT ON COLUMN public.commissions.rate IS 'DEPRECATED: replaced by rule_kind/rule_value';
COMMENT ON COLUMN public.commissions.amount_cents IS 'DEPRECATED: replaced by amount';
COMMENT ON COLUMN public.memberships.commission_rate IS 'DEPRECATED: replaced by commission_rules';

-- legacy rows were created at completion (before payment); keep them as cancelled history
UPDATE public.commissions SET status='cancelled', cancelled_at=now(), amount=amount_cents/100.0,
  rule_scope='Legado (gerada antes do pagamento)', ref_date=(created_at at time zone 'America/Sao_Paulo')::date;

ALTER TABLE public.commissions DROP CONSTRAINT commissions_appointment_id_key;
CREATE UNIQUE INDEX commissions_one_active_per_appointment ON public.commissions(appointment_id) WHERE status <> 'cancelled';
CREATE INDEX commissions_shop_ref ON public.commissions(barbershop_id, ref_date);
CREATE INDEX commissions_member ON public.commissions(membership_id, status);
CREATE INDEX commissions_payout ON public.commissions(payout_entry_id);

DROP POLICY IF EXISTS "commissions read" ON public.commissions;
CREATE POLICY "commissions read" ON public.commissions FOR SELECT TO authenticated
  USING (public.can_manage_finance(barbershop_id) OR public.is_platform_admin(auth.uid())
    OR (public.is_member(auth.uid(), barbershop_id) AND membership_id = public.my_membership_id(barbershop_id)));

-- Old trigger generated commissions on completion; replaced by payment-driven sync.
DROP TRIGGER IF EXISTS appt_commission ON public.appointments;

CREATE OR REPLACE FUNCTION public._sync_commission(_appointment uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare a appointments; e financial_entries; c commissions; r commission_rules; scope text; amt numeric;
begin
  if _appointment is null then return; end if;
  select * into a from appointments where id=_appointment;
  if a.id is null then return; end if;
  select * into e from financial_entries where appointment_id=a.id and type='income' and status='paid' limit 1;
  select * into c from commissions where appointment_id=a.id and status<>'cancelled' limit 1;

  if a.status='completed' and e.id is not null then
    if c.id is not null then return; end if;
    select * into r from commission_rules where barbershop_id=a.barbershop_id and membership_id=a.barber_id and service_id=a.service_id;
    scope := 'Barbeiro + serviço';
    if r.id is null then select * into r from commission_rules where barbershop_id=a.barbershop_id and membership_id is null and service_id=a.service_id; scope := 'Serviço'; end if;
    if r.id is null then select * into r from commission_rules where barbershop_id=a.barbershop_id and membership_id=a.barber_id and service_id is null; scope := 'Barbeiro'; end if;
    if r.id is null then select * into r from commission_rules where barbershop_id=a.barbershop_id and membership_id is null and service_id is null; scope := 'Geral'; end if;
    if r.id is null then scope := 'Sem regra'; amt := 0;
    elsif r.kind='percent' then amt := round(e.amount * r.value / 100, 2);
    else amt := r.value; end if;
    insert into commissions(barbershop_id, appointment_id, membership_id, income_entry_id, service_price, base_amount,
      rule_kind, rule_value, rule_scope, amount, amount_cents, rate, ref_date, status)
    values (a.barbershop_id, a.id, a.barber_id, e.id, a.price_cents/100.0, e.amount,
      r.kind, r.value, scope, amt, round(amt*100)::int, case when r.kind='percent' then r.value else 0 end, e.entry_date,
      case when amt = 0 then 'paid'::commission_status else 'pending' end);
  elsif c.id is not null then
    if c.status='paid' and c.amount > 0 then
      raise exception 'A comissão deste atendimento já foi repassada ao profissional. Estorne o repasse antes.';
    end if;
    update commissions set status='cancelled', cancelled_at=now() where id=c.id;
  end if;
end $$;
REVOKE EXECUTE ON FUNCTION public._sync_commission(uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.appointment_commission_sync()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  if old.status is distinct from new.status then perform public._sync_commission(new.id); end if;
  return new;
end $$;
CREATE TRIGGER appt_commission_sync AFTER UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.appointment_commission_sync();

CREATE OR REPLACE FUNCTION public.financial_entry_sync()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  if tg_op='UPDATE' and old.appointment_id is not null and old.appointment_id is distinct from new.appointment_id then
    perform public._sync_commission(old.appointment_id);
  end if;
  if new.appointment_id is not null then perform public._sync_commission(new.appointment_id); end if;
  -- payout reversed: commissions go back to pending (history kept in the cancelled expense)
  if tg_op='UPDATE' and old.status='paid' and new.status<>'paid'
     and exists(select 1 from commissions where payout_entry_id=new.id) then
    update commissions set status='pending', paid_at=null, payout_entry_id=null where payout_entry_id=new.id and status='paid';
  end if;
  return new;
end $$;
CREATE TRIGGER financial_entry_sync AFTER INSERT OR UPDATE ON public.financial_entries
  FOR EACH ROW EXECUTE FUNCTION public.financial_entry_sync();

-- payout expenses may only be cancelled, not edited
CREATE OR REPLACE FUNCTION public.financial_entry_payout_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  if exists(select 1 from commissions where payout_entry_id=old.id)
     and (new.amount <> old.amount or new.type <> old.type or new.status = 'pending') then
    raise exception 'Repasses de comissão não podem ser editados; cancele o repasse e registre novamente.';
  end if;
  return new;
end $$;
CREATE TRIGGER financial_entry_payout_guard BEFORE UPDATE ON public.financial_entries
  FOR EACH ROW EXECUTE FUNCTION public.financial_entry_payout_guard();

CREATE OR REPLACE FUNCTION public.financial_entry_no_delete_linked()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  if old.appointment_id is not null or exists(select 1 from commissions where payout_entry_id=old.id or income_entry_id=old.id) then
    raise exception 'Este lançamento está ligado a atendimento ou comissão; cancele em vez de excluir.';
  end if;
  return old;
end $$;
CREATE TRIGGER financial_entry_no_delete_linked BEFORE DELETE ON public.financial_entries
  FOR EACH ROW EXECUTE FUNCTION public.financial_entry_no_delete_linked();

-- Payment of an appointment ------------------------------------------------
CREATE OR REPLACE FUNCTION public.staff_register_payment(_appointment uuid, _method payment_method, _amount numeric DEFAULT NULL, _date date DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare a appointments; e financial_entries; cat uuid; v_tz text; v_amount numeric; v_date date; v_id uuid;
begin
  select * into a from appointments where id=_appointment for update;
  if a.id is null or not public.can_manage_finance(a.barbershop_id) then raise exception 'Sem permissão para registrar pagamentos.'; end if;
  if a.status <> 'completed' then raise exception 'Conclua o atendimento antes de registrar o pagamento.'; end if;
  if _method is null then raise exception 'Informe a forma de pagamento.'; end if;
  v_amount := coalesce(_amount, a.price_cents/100.0);
  if v_amount <= 0 then raise exception 'Valor inválido.'; end if;
  select coalesce(timezone,'America/Sao_Paulo') into v_tz from barbershop_settings where barbershop_id=a.barbershop_id;
  v_date := coalesce(_date, (now() at time zone coalesce(v_tz,'America/Sao_Paulo'))::date);
  select * into e from financial_entries where appointment_id=a.id and status<>'cancelled' for update;
  if e.id is not null then
    if e.status='paid' then raise exception 'Este atendimento já está pago.'; end if;
    update financial_entries set status='paid', payment_method=_method, amount=v_amount, entry_date=v_date where id=e.id;
    return e.id;
  end if;
  select id into cat from financial_categories where barbershop_id=a.barbershop_id and type='income' and name='Serviços';
  insert into financial_entries(barbershop_id, type, description, amount, category_id, entry_date, payment_method, status, appointment_id)
  values (a.barbershop_id, 'income', concat_ws(' — ', coalesce(a.service_name,'Atendimento'), a.client_name), v_amount, cat, v_date, _method, 'paid', a.id)
  returning id into v_id;
  return v_id;
end $$;
REVOKE EXECUTE ON FUNCTION public.staff_register_payment(uuid, payment_method, numeric, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.staff_register_payment(uuid, payment_method, numeric, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.staff_reverse_payment(_appointment uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare a appointments; n int;
begin
  select * into a from appointments where id=_appointment;
  if a.id is null or not public.can_manage_finance(a.barbershop_id) then raise exception 'Sem permissão.'; end if;
  update financial_entries set status='cancelled' where appointment_id=a.id and status<>'cancelled';
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Não há pagamento registrado para este atendimento.'; end if;
end $$;
REVOKE EXECUTE ON FUNCTION public.staff_reverse_payment(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.staff_reverse_payment(uuid) TO authenticated;

-- Payment status visible to whoever can see the appointment (barbers included)
CREATE OR REPLACE FUNCTION public.appointment_payment_info(_appointment uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
declare a appointments; e financial_entries; c commissions;
begin
  select * into a from appointments where id=_appointment;
  if a.id is null or not (public._can_manage_appointment(a) or public.can_manage_finance(a.barbershop_id)) then return null; end if;
  select * into e from financial_entries where appointment_id=a.id and status<>'cancelled' limit 1;
  select * into c from commissions where appointment_id=a.id and status<>'cancelled' limit 1;
  return jsonb_build_object(
    'payment_status', coalesce(e.status::text, 'none'), 'method', e.payment_method, 'amount', e.amount, 'date', e.entry_date,
    'commission_status', c.status, 'commission_amount', c.amount, 'commission_scope', c.rule_scope);
end $$;
REVOKE EXECUTE ON FUNCTION public.appointment_payment_info(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.appointment_payment_info(uuid) TO authenticated;

-- Commission payout --------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pay_commissions(_shop uuid, _ids uuid[], _method payment_method, _date date DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare v_member uuid; v_total numeric; v_count int; v_name text; cat uuid; v_id uuid; v_tz text;
begin
  if not public.can_manage_finance(_shop) then raise exception 'Sem permissão para repassar comissões.'; end if;
  if _method is null then raise exception 'Informe a forma de pagamento.'; end if;
  perform 1 from commissions where id = any(_ids) for update;
  select count(*), count(distinct membership_id), sum(amount), min(membership_id::text)::uuid
    into v_count, v_total, v_total, v_member from commissions where id = any(_ids);
  select count(*), sum(amount) into v_count, v_total from commissions
    where id = any(_ids) and barbershop_id=_shop and status='pending';
  if v_count = 0 or v_count <> coalesce(array_length(_ids,1),0) then raise exception 'Selecione apenas comissões pendentes desta barbearia.'; end if;
  if (select count(distinct membership_id) from commissions where id = any(_ids)) > 1 then raise exception 'Repasse um profissional por vez.'; end if;
  select membership_id into v_member from commissions where id = _ids[1];
  select coalesce(p.full_name,'Profissional') into v_name from memberships m left join profiles p on p.id=m.user_id where m.id=v_member;
  select id into cat from financial_categories where barbershop_id=_shop and type='expense' and name='Salários e comissões';
  select coalesce(timezone,'America/Sao_Paulo') into v_tz from barbershop_settings where barbershop_id=_shop;
  insert into financial_entries(barbershop_id, type, description, amount, category_id, entry_date, payment_method, status)
  values (_shop, 'expense', format('Repasse de comissões — %s (%s atend.)', v_name, v_count), v_total, cat,
    coalesce(_date, (now() at time zone coalesce(v_tz,'America/Sao_Paulo'))::date), _method, 'paid')
  returning id into v_id;
  update commissions set status='paid', paid_at=now(), payout_entry_id=v_id where id = any(_ids);
  return v_id;
end $$;
REVOKE EXECUTE ON FUNCTION public.pay_commissions(uuid, uuid[], payment_method, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.pay_commissions(uuid, uuid[], payment_method, date) TO authenticated;

-- Reports (computed server-side) -------------------------------------------
CREATE OR REPLACE FUNCTION public.finance_report(_shop uuid, _from date, _to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
declare v_tz text; res jsonb; f date := coalesce(_from, '1900-01-01'); t date := coalesce(_to, '2999-12-31');
begin
  if not (public.can_manage_finance(_shop) or public.is_platform_admin(auth.uid())) then raise exception 'Sem permissão.'; end if;
  select coalesce(timezone,'America/Sao_Paulo') into v_tz from barbershop_settings where barbershop_id=_shop;
  v_tz := coalesce(v_tz,'America/Sao_Paulo');
  with e as (select * from financial_entries where barbershop_id=_shop and entry_date between f and t),
  c as (select * from commissions where barbershop_id=_shop and status<>'cancelled' and ref_date between f and t),
  ap as (select * from appointments where barbershop_id=_shop and status='completed' and (starts_at at time zone v_tz)::date between f and t),
  paid_appt as (select e.amount, a.barber_id, a.service_id, coalesce(a.service_name, s.name) service_name
     from e join appointments a on a.id=e.appointment_id left join services s on s.id=a.service_id
     where e.type='income' and e.status='paid')
  select jsonb_build_object(
    'income_paid', coalesce((select sum(amount) from e where type='income' and status='paid'),0),
    'income_pending', coalesce((select sum(amount) from e where type='income' and status='pending'),0),
    'expense_paid', coalesce((select sum(amount) from e where type='expense' and status='paid'),0),
    'expense_pending', coalesce((select sum(amount) from e where type='expense' and status='pending'),0),
    'commission_generated', coalesce((select sum(amount) from c),0),
    'commission_pending', coalesce((select sum(amount) from c where status='pending'),0),
    'commission_paid', coalesce((select sum(amount) from c where status='paid'),0),
    'commission_pending_all', coalesce((select sum(amount) from commissions where barbershop_id=_shop and status='pending'),0),
    'cash_balance', coalesce((select sum(case when type='income' then amount else -amount end) from financial_entries
        where barbershop_id=_shop and status='paid' and entry_date <= t),0),
    'appointments_completed', (select count(*) from ap),
    'appointments_paid', (select count(*) from paid_appt),
    'appointments_paid_amount', coalesce((select sum(amount) from paid_appt),0),
    'by_barber', coalesce((select jsonb_agg(x order by x->>'revenue' desc) from (
        select jsonb_build_object('membership_id', m.id, 'name', coalesce(p.full_name,'Profissional'),
          'completed', (select count(*) from ap where ap.barber_id=m.id),
          'paid_count', (select count(*) from paid_appt pa where pa.barber_id=m.id),
          'revenue', coalesce((select sum(amount) from paid_appt pa where pa.barber_id=m.id),0),
          'commission', coalesce((select sum(amount) from c where c.membership_id=m.id),0),
          'commission_pending', coalesce((select sum(amount) from c where c.membership_id=m.id and c.status='pending'),0),
          'commission_paid', coalesce((select sum(amount) from c where c.membership_id=m.id and c.status='paid'),0)) x
        from memberships m left join profiles p on p.id=m.user_id
        where m.barbershop_id=_shop and (exists(select 1 from ap where ap.barber_id=m.id) or exists(select 1 from c where c.membership_id=m.id))
      ) q),'[]'::jsonb),
    'by_service', coalesce((select jsonb_agg(jsonb_build_object('service', sname, 'completed', cnt, 'paid_count', pc, 'revenue', rev) order by cnt desc, rev desc) from (
        select coalesce(ap.service_name, s.name, 'Serviço') sname, count(*) cnt,
          count(pa.amount) pc, coalesce(sum(pa.amount),0) rev
        from ap left join services s on s.id=ap.service_id
        left join lateral (select fe.amount from financial_entries fe where fe.appointment_id=ap.id and fe.status='paid' and fe.type='income' limit 1) pa on true
        group by 1) q),'[]'::jsonb),
    'appointments', coalesce((select jsonb_agg(jsonb_build_object('id', ap.id, 'starts_at', ap.starts_at, 'client', ap.client_name,
          'service', ap.service_name, 'price', ap.price_cents/100.0, 'barber', coalesce(p.full_name,'—'),
          'payment', coalesce(fe.status::text,'none'), 'paid_amount', fe.amount, 'method', fe.payment_method,
          'commission', cm.amount, 'commission_status', cm.status) order by ap.starts_at desc)
        from (select * from ap order by starts_at desc limit 1000) ap
        left join memberships m on m.id=ap.barber_id left join profiles p on p.id=m.user_id
        left join lateral (select * from financial_entries x where x.appointment_id=ap.id and x.status<>'cancelled' limit 1) fe on true
        left join lateral (select * from commissions y where y.appointment_id=ap.id and y.status<>'cancelled' limit 1) cm on true),'[]'::jsonb)
  ) into res;
  return res;
end $$;
REVOKE EXECUTE ON FUNCTION public.finance_report(uuid, date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.finance_report(uuid, date, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.my_finance_report(_shop uuid, _from date, _to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
declare me uuid := public.my_membership_id(_shop); v_tz text; f date := coalesce(_from,'1900-01-01'); t date := coalesce(_to,'2999-12-31');
begin
  if me is null then raise exception 'Sem permissão.'; end if;
  select coalesce(timezone,'America/Sao_Paulo') into v_tz from barbershop_settings where barbershop_id=_shop;
  v_tz := coalesce(v_tz,'America/Sao_Paulo');
  return (with ap as (select * from appointments where barbershop_id=_shop and barber_id=me and status='completed'
                        and (starts_at at time zone v_tz)::date between f and t),
               c as (select * from commissions where barbershop_id=_shop and membership_id=me and status<>'cancelled' and ref_date between f and t)
    select jsonb_build_object(
      'appointments_completed', (select count(*) from ap),
      'services_value', coalesce((select sum(price_cents)/100.0 from ap),0),
      'commission_generated', coalesce((select sum(amount) from c),0),
      'commission_pending', coalesce((select sum(amount) from c where status='pending'),0),
      'commission_paid', coalesce((select sum(amount) from c where status='paid'),0),
      'commission_pending_all', coalesce((select sum(amount) from commissions where membership_id=me and status='pending'),0),
      'received_in_period', coalesce((select sum(amount) from commissions where membership_id=me and status='paid'
           and (paid_at at time zone v_tz)::date between f and t),0),
      'by_service', coalesce((select jsonb_agg(jsonb_build_object('service', s, 'count', n, 'value', v) order by n desc) from (
           select coalesce(service_name,'Serviço') s, count(*) n, sum(price_cents)/100.0 v from ap group by 1) q),'[]'::jsonb),
      'history', coalesce((select jsonb_agg(jsonb_build_object('id', ap.id, 'starts_at', ap.starts_at, 'client', ap.client_name,
           'service', ap.service_name, 'price', ap.price_cents/100.0, 'commission', cm.amount, 'commission_status', cm.status,
           'rule', cm.rule_scope, 'paid_at', cm.paid_at) order by ap.starts_at desc)
         from (select * from ap order by starts_at desc limit 500) ap
         left join lateral (select * from commissions y where y.appointment_id=ap.id and y.status<>'cancelled' limit 1) cm on true),'[]'::jsonb)
    ));
end $$;
REVOKE EXECUTE ON FUNCTION public.my_finance_report(uuid, date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_finance_report(uuid, date, date) TO authenticated;