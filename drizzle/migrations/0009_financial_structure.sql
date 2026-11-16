CREATE TYPE public.finance_entry_type AS ENUM ('income','expense');
CREATE TYPE public.finance_entry_status AS ENUM ('pending','paid','cancelled');

ALTER TABLE public.memberships ADD COLUMN can_manage_finance boolean NOT NULL DEFAULT false;
COMMENT ON TABLE public.payments IS 'DEPRECATED: replaced by financial_entries';

CREATE OR REPLACE FUNCTION public.can_manage_finance(_shop uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select exists(select 1 from memberships m where m.user_id = auth.uid() and m.barbershop_id = _shop
    and m.active and (m.role = 'owner' or m.can_manage_finance))
$$;
REVOKE EXECUTE ON FUNCTION public.can_manage_finance(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_finance(uuid) TO authenticated;

CREATE TABLE public.financial_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id uuid NOT NULL REFERENCES public.barbershops(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) between 1 and 60),
  type public.finance_entry_type NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (barbershop_id, type, name),
  UNIQUE (id, barbershop_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.financial_categories TO authenticated;
GRANT ALL ON public.financial_categories TO service_role;
ALTER TABLE public.financial_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin categories read" ON public.financial_categories FOR SELECT TO authenticated
  USING (public.can_manage_finance(barbershop_id) OR public.is_platform_admin(auth.uid()));
CREATE POLICY "fin categories write" ON public.financial_categories FOR ALL TO authenticated
  USING (public.can_manage_finance(barbershop_id)) WITH CHECK (public.can_manage_finance(barbershop_id));

CREATE TABLE public.financial_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id uuid NOT NULL REFERENCES public.barbershops(id) ON DELETE CASCADE,
  type public.finance_entry_type NOT NULL,
  description text NOT NULL CHECK (length(btrim(description)) between 1 and 200),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  category_id uuid,
  entry_date date NOT NULL DEFAULT current_date,
  payment_method public.payment_method,
  status public.finance_entry_status NOT NULL DEFAULT 'pending',
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (category_id, barbershop_id) REFERENCES public.financial_categories(id, barbershop_id),
  CHECK (appointment_id IS NULL OR type = 'income'),
  CHECK (status <> 'paid' OR payment_method IS NOT NULL)
);
CREATE UNIQUE INDEX financial_entries_one_per_appointment ON public.financial_entries(appointment_id)
  WHERE appointment_id IS NOT NULL AND status <> 'cancelled';
CREATE INDEX financial_entries_shop_date ON public.financial_entries(barbershop_id, entry_date DESC);
CREATE INDEX financial_entries_shop_type_status ON public.financial_entries(barbershop_id, type, status);
CREATE INDEX financial_entries_category ON public.financial_entries(category_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.financial_entries TO authenticated;
GRANT ALL ON public.financial_entries TO service_role;
ALTER TABLE public.financial_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin entries read" ON public.financial_entries FOR SELECT TO authenticated
  USING (public.can_manage_finance(barbershop_id) OR public.is_platform_admin(auth.uid()));
CREATE POLICY "fin entries write" ON public.financial_entries FOR ALL TO authenticated
  USING (public.can_manage_finance(barbershop_id)) WITH CHECK (public.can_manage_finance(barbershop_id));

CREATE OR REPLACE FUNCTION public.financial_entry_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  if tg_op = 'UPDATE' then
    new.barbershop_id := old.barbershop_id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  else
    new.created_by := coalesce(auth.uid(), new.created_by);
  end if;
  new.updated_at := now();
  if new.appointment_id is not null and not exists(
    select 1 from appointments where id = new.appointment_id and barbershop_id = new.barbershop_id) then
    raise exception 'Cross-tenant reference not allowed';
  end if;
  if new.category_id is not null and not exists(
    select 1 from financial_categories where id = new.category_id and type = new.type) then
    raise exception 'Category type does not match entry type';
  end if;
  return new;
end $$;
CREATE TRIGGER financial_entry_guard BEFORE INSERT OR UPDATE ON public.financial_entries
  FOR EACH ROW EXECUTE FUNCTION public.financial_entry_guard();

CREATE OR REPLACE FUNCTION public.seed_financial_categories(_shop uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  insert into financial_categories(barbershop_id, name, type)
  select _shop, n, t::finance_entry_type from (values
    ('Serviços','income'),('Produtos','income'),('Outras receitas','income'),
    ('Aluguel','expense'),('Produtos e insumos','expense'),('Contas (água, luz, internet)','expense'),
    ('Salários e comissões','expense'),('Manutenção','expense'),('Marketing','expense'),('Outras despesas','expense')
  ) v(n,t) on conflict do nothing
$$;
REVOKE EXECUTE ON FUNCTION public.seed_financial_categories(uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.seed_financial_categories_trg()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin perform public.seed_financial_categories(new.id); return new; end $$;
CREATE TRIGGER barbershops_seed_fin_categories AFTER INSERT ON public.barbershops
  FOR EACH ROW EXECUTE FUNCTION public.seed_financial_categories_trg();

SELECT public.seed_financial_categories(id) FROM public.barbershops;