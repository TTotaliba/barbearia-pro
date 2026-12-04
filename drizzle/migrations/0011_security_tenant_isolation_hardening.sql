-- Anonymous visitors use only the explicitly public RPCs, never appointment tables.
REVOKE ALL ON TABLE public.appointments FROM anon;

-- Row Level Security does not protect TRUNCATE; neither visitors nor signed-in users need it.
REVOKE TRUNCATE ON TABLE
  public.appointments,
  public.barber_availability,
  public.barber_date_overrides,
  public.barber_services,
  public.barber_settings,
  public.barbershop_settings,
  public.barbershops,
  public.business_hours,
  public.clients,
  public.commission_rules,
  public.commissions,
  public.financial_categories,
  public.financial_entries,
  public.invitations,
  public.memberships,
  public.payments,
  public.platform_admins,
  public.profiles,
  public.services,
  public.time_off
FROM anon, authenticated;

-- Helpers used by RLS require a session, but must not be callable by visitors.
REVOKE EXECUTE ON FUNCTION public.is_platform_admin(uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.is_member(uuid, uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.has_shop_role(uuid, uuid, public.shop_role) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.my_membership_id(uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.shares_shop(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_admin(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_shop_role(uuid, uuid, public.shop_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.my_membership_id(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.shares_shop(uuid, uuid) TO authenticated, service_role;

-- Trigger functions are internal implementation details, not public API endpoints.
REVOKE EXECUTE ON FUNCTION public.appointment_commission_sync() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.appointment_defaults() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.check_membership_shop() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.check_same_shop() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.commission_rule_guard() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_default_settings() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.financial_entry_guard() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.financial_entry_no_delete_linked() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.financial_entry_payout_guard() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.financial_entry_sync() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_appointment_completed() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.init_professional() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.protect_shop_admin_fields() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.seed_financial_categories_trg() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.appointment_commission_sync() TO service_role;
GRANT EXECUTE ON FUNCTION public.appointment_defaults() TO service_role;
GRANT EXECUTE ON FUNCTION public.check_membership_shop() TO service_role;
GRANT EXECUTE ON FUNCTION public.check_same_shop() TO service_role;
GRANT EXECUTE ON FUNCTION public.commission_rule_guard() TO service_role;
GRANT EXECUTE ON FUNCTION public.create_default_settings() TO service_role;
GRANT EXECUTE ON FUNCTION public.financial_entry_guard() TO service_role;
GRANT EXECUTE ON FUNCTION public.financial_entry_no_delete_linked() TO service_role;
GRANT EXECUTE ON FUNCTION public.financial_entry_payout_guard() TO service_role;
GRANT EXECUTE ON FUNCTION public.financial_entry_sync() TO service_role;
GRANT EXECUTE ON FUNCTION public.handle_appointment_completed() TO service_role;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;
GRANT EXECUTE ON FUNCTION public.init_professional() TO service_role;
GRANT EXECUTE ON FUNCTION public.protect_shop_admin_fields() TO service_role;
GRANT EXECUTE ON FUNCTION public.seed_financial_categories_trg() TO service_role;

-- A barber needs their own profile; owners and platform admins need their staff profiles.
CREATE OR REPLACE FUNCTION public.can_read_staff_profile(_profile uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _profile = auth.uid()
    OR public.is_platform_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.memberships m
      WHERE m.user_id = _profile
        AND public.has_shop_role(auth.uid(), m.barbershop_id, 'owner')
    )
$$;
REVOKE EXECUTE ON FUNCTION public.can_read_staff_profile(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_read_staff_profile(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "own profile read" ON public.profiles;
CREATE POLICY "own profile read" ON public.profiles FOR SELECT TO authenticated
  USING (public.can_read_staff_profile(id));

-- Membership reads and writes follow the actual role instead of shop membership alone.
DROP POLICY IF EXISTS "memberships read" ON public.memberships;
CREATE POLICY "memberships read" ON public.memberships FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_platform_admin(auth.uid())
    OR public.has_shop_role(auth.uid(), barbershop_id, 'owner')
  );

DROP POLICY IF EXISTS "memberships manage" ON public.memberships;
CREATE POLICY "memberships admin insert" ON public.memberships FOR INSERT TO authenticated
  WITH CHECK (public.is_platform_admin(auth.uid()));
CREATE POLICY "memberships admin update" ON public.memberships FOR UPDATE TO authenticated
  USING (public.is_platform_admin(auth.uid())) WITH CHECK (public.is_platform_admin(auth.uid()));
CREATE POLICY "memberships admin delete" ON public.memberships FOR DELETE TO authenticated
  USING (public.is_platform_admin(auth.uid()));
CREATE POLICY "memberships owner insert" ON public.memberships FOR INSERT TO authenticated
  WITH CHECK (
    public.has_shop_role(auth.uid(), barbershop_id, 'owner')
    AND role = 'barber'::public.shop_role
    AND user_id <> auth.uid()
  );
CREATE POLICY "memberships owner update" ON public.memberships FOR UPDATE TO authenticated
  USING (
    public.has_shop_role(auth.uid(), barbershop_id, 'owner')
    AND role = 'barber'::public.shop_role
    AND user_id <> auth.uid()
  )
  WITH CHECK (
    public.has_shop_role(auth.uid(), barbershop_id, 'owner')
    AND role = 'barber'::public.shop_role
    AND user_id <> auth.uid()
  );
CREATE POLICY "memberships owner delete" ON public.memberships FOR DELETE TO authenticated
  USING (
    public.has_shop_role(auth.uid(), barbershop_id, 'owner')
    AND role = 'barber'::public.shop_role
    AND user_id <> auth.uid()
  );

-- Owners may manage barbers, but cannot rewrite account identity or move a membership.
CREATE OR REPLACE FUNCTION public.membership_identity_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND NOT public.is_platform_admin(auth.uid())
     AND (NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.barbershop_id IS DISTINCT FROM OLD.barbershop_id) THEN
    RAISE EXCEPTION 'O usuário e a barbearia de um vínculo não podem ser alterados.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.membership_identity_guard() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.membership_identity_guard() TO service_role;
CREATE TRIGGER membership_identity_guard BEFORE UPDATE ON public.memberships
  FOR EACH ROW EXECUTE FUNCTION public.membership_identity_guard();

-- Client records cannot be moved into another tenant through a manipulated update.
CREATE OR REPLACE FUNCTION public.client_tenant_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.barbershop_id IS DISTINCT FROM OLD.barbershop_id THEN
    RAISE EXCEPTION 'O cliente não pode ser transferido para outra barbearia.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.client_tenant_guard() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.client_tenant_guard() TO service_role;
CREATE TRIGGER client_tenant_guard BEFORE UPDATE ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.client_tenant_guard();

-- Barbers see only their own scheduling data; owners keep shop-wide management.
DROP POLICY IF EXISTS "barber_settings read" ON public.barber_settings;
CREATE POLICY "barber_settings read" ON public.barber_settings FOR SELECT TO authenticated
  USING (
    public.has_shop_role(auth.uid(), barbershop_id, 'owner')
    OR (public.is_member(auth.uid(), barbershop_id) AND membership_id = public.my_membership_id(barbershop_id))
  );

DROP POLICY IF EXISTS "availability read" ON public.barber_availability;
CREATE POLICY "availability read" ON public.barber_availability FOR SELECT TO authenticated
  USING (
    public.has_shop_role(auth.uid(), barbershop_id, 'owner')
    OR (public.is_member(auth.uid(), barbershop_id) AND membership_id = public.my_membership_id(barbershop_id))
  );

DROP POLICY IF EXISTS "overrides read" ON public.barber_date_overrides;
CREATE POLICY "overrides read" ON public.barber_date_overrides FOR SELECT TO authenticated
  USING (
    public.has_shop_role(auth.uid(), barbershop_id, 'owner')
    OR (public.is_member(auth.uid(), barbershop_id) AND membership_id = public.my_membership_id(barbershop_id))
  );

DROP POLICY IF EXISTS "time_off read" ON public.time_off;
CREATE POLICY "time_off read" ON public.time_off FOR SELECT TO authenticated
  USING (
    public.has_shop_role(auth.uid(), barbershop_id, 'owner')
    OR (public.is_member(auth.uid(), barbershop_id) AND membership_id = public.my_membership_id(barbershop_id))
  );

-- The agenda needs only the caller's professional record unless they manage the shop.
CREATE OR REPLACE FUNCTION public.shop_professionals(_shop uuid)
RETURNS TABLE(id uuid, user_id uuid, name text, role public.shop_role, active boolean, accepts_bookings boolean, slot_minutes int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (public.is_member(auth.uid(), _shop) OR public.is_platform_admin(auth.uid())) THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;
  RETURN QUERY
    SELECT m.id, m.user_id, coalesce(nullif(btrim(p.full_name), ''), 'Profissional'), m.role, m.active,
           coalesce(bs.accepts_bookings, false), coalesce(bs.slot_minutes, 30)
    FROM public.memberships m
    LEFT JOIN public.profiles p ON p.id = m.user_id
    LEFT JOIN public.barber_settings bs ON bs.membership_id = m.id
    WHERE m.barbershop_id = _shop
      AND (
        public.has_shop_role(auth.uid(), _shop, 'owner')
        OR public.is_platform_admin(auth.uid())
        OR m.id = public.my_membership_id(_shop)
      )
    ORDER BY m.role, p.full_name;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.shop_professionals(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.shop_professionals(uuid) TO authenticated, service_role;

-- Deprecated payment records remain protected by the same finance permission as current entries.
DROP POLICY IF EXISTS "payments read" ON public.payments;
CREATE POLICY "payments read" ON public.payments FOR SELECT TO authenticated
  USING (public.can_manage_finance(barbershop_id) OR public.is_platform_admin(auth.uid()));
