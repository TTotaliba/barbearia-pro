
create extension if not exists btree_gist;

create type public.shop_role as enum ('owner','barber');
create type public.shop_status as enum ('active','suspended');
create type public.appointment_status as enum ('scheduled','confirmed','completed','cancelled','no_show');
create type public.payment_method as enum ('cash','pix','credit_card','debit_card','other');

create or replace function public.set_updated_at() returns trigger language plpgsql set search_path=public as $$
begin new.updated_at = now(); return new; end $$;

-- profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

-- platform admins
create table public.platform_admins (
  user_id uuid primary key,
  created_at timestamptz not null default now()
);
grant select on public.platform_admins to authenticated;
grant all on public.platform_admins to service_role;
alter table public.platform_admins enable row level security;

-- barbershops
create table public.barbershops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status public.shop_status not null default 'active',
  plan text not null default 'basic',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.barbershops to authenticated;
grant all on public.barbershops to service_role;
alter table public.barbershops enable row level security;

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  role public.shop_role not null,
  commission_rate numeric(5,2) not null default 0 check (commission_rate between 0 and 100),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, barbershop_id)
);
create index on public.memberships(barbershop_id);
create index on public.memberships(user_id);
grant select, insert, update, delete on public.memberships to authenticated;
grant all on public.memberships to service_role;
alter table public.memberships enable row level security;

-- security definer helpers
create or replace function public.is_platform_admin(_uid uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.platform_admins where user_id=_uid)
$$;

create or replace function public.is_member(_uid uuid, _shop uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.memberships m join public.barbershops b on b.id=m.barbershop_id
    where m.user_id=_uid and m.barbershop_id=_shop and m.active and b.status='active')
$$;

create or replace function public.has_shop_role(_uid uuid, _shop uuid, _role public.shop_role) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.memberships m join public.barbershops b on b.id=m.barbershop_id
    where m.user_id=_uid and m.barbershop_id=_shop and m.role=_role and m.active and b.status='active')
$$;

create or replace function public.my_membership_id(_shop uuid) returns uuid
language sql stable security definer set search_path=public as $$
  select m.id from public.memberships m where m.user_id=auth.uid() and m.barbershop_id=_shop and m.active limit 1
$$;

create or replace function public.shares_shop(_a uuid, _b uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.memberships m1 join public.memberships m2 on m1.barbershop_id=m2.barbershop_id
    where m1.user_id=_a and m2.user_id=_b and m1.active)
$$;

-- Bootstrap: first user can claim superadmin only while none exists
create or replace function public.claim_platform_admin() returns boolean
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  perform pg_advisory_xact_lock(424242);
  if exists(select 1 from public.platform_admins) then return false; end if;
  insert into public.platform_admins(user_id) values (auth.uid());
  return true;
end $$;
create or replace function public.platform_has_admin() returns boolean
language sql stable security definer set search_path=public as $$ select exists(select 1 from public.platform_admins) $$;
revoke execute on function public.claim_platform_admin() from public, anon;
grant execute on function public.claim_platform_admin() to authenticated;
revoke execute on function public.platform_has_admin() from public, anon;
grant execute on function public.platform_has_admin() to authenticated;

-- profile on signup
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- settings
create table public.barbershop_settings (
  barbershop_id uuid primary key references public.barbershops(id) on delete cascade,
  primary_color text not null default '#c8a24a' check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  secondary_color text not null default '#1a1a1a' check (secondary_color ~ '^#[0-9a-fA-F]{6}$'),
  logo_url text,
  timezone text not null default 'America/Sao_Paulo',
  slot_minutes int not null default 15 check (slot_minutes in (5,10,15,20,30,60)),
  cancel_policy_hours int not null default 2 check (cancel_policy_hours >= 0),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.barbershop_settings to authenticated;
grant all on public.barbershop_settings to service_role;
alter table public.barbershop_settings enable row level security;

create or replace function public.create_default_settings() returns trigger
language plpgsql security definer set search_path=public as $$
begin insert into public.barbershop_settings(barbershop_id) values (new.id); return new; end $$;
create trigger barbershop_default_settings after insert on public.barbershops for each row execute function public.create_default_settings();

create table public.business_hours (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  opens_at time,
  closes_at time,
  closed boolean not null default false,
  unique (barbershop_id, weekday),
  check (closed or (opens_at is not null and closes_at is not null and closes_at > opens_at))
);
grant select, insert, update, delete on public.business_hours to authenticated;
grant all on public.business_hours to service_role;
alter table public.business_hours enable row level security;

create table public.services (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  name text not null,
  description text,
  price_cents int not null check (price_cents >= 0),
  duration_min int not null check (duration_min > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.services(barbershop_id);
grant select, insert, update, delete on public.services to authenticated;
grant all on public.services to service_role;
alter table public.services enable row level security;

create table public.barber_services (
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  membership_id uuid not null references public.memberships(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  primary key (membership_id, service_id)
);
create index on public.barber_services(barbershop_id);
grant select, insert, delete on public.barber_services to authenticated;
grant all on public.barber_services to service_role;
alter table public.barber_services enable row level security;

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  name text not null,
  phone text,
  email text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.clients(barbershop_id);
grant select, insert, update, delete on public.clients to authenticated;
grant all on public.clients to service_role;
alter table public.clients enable row level security;

create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  membership_id uuid not null references public.memberships(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  check (ends_at > starts_at)
);
create index on public.time_off(barbershop_id);
grant select, insert, update, delete on public.time_off to authenticated;
grant all on public.time_off to service_role;
alter table public.time_off enable row level security;

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete restrict,
  barber_id uuid not null references public.memberships(id) on delete restrict,
  service_id uuid not null references public.services(id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.appointment_status not null default 'scheduled',
  price_cents int not null check (price_cents >= 0),
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  exclude using gist (barber_id with =, tstzrange(starts_at, ends_at) with &&)
    where (status in ('scheduled','confirmed','completed'))
);
create index on public.appointments(barbershop_id, starts_at);
grant select, insert, update, delete on public.appointments to authenticated;
grant all on public.appointments to service_role;
alter table public.appointments enable row level security;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  amount_cents int not null check (amount_cents > 0),
  method public.payment_method not null,
  paid_at timestamptz not null default now()
);
create index on public.payments(barbershop_id);
grant select, insert, update, delete on public.payments to authenticated;
grant all on public.payments to service_role;
alter table public.payments enable row level security;

create table public.commissions (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  appointment_id uuid not null unique references public.appointments(id) on delete cascade,
  membership_id uuid not null references public.memberships(id) on delete restrict,
  rate numeric(5,2) not null,
  amount_cents int not null,
  created_at timestamptz not null default now()
);
create index on public.commissions(barbershop_id);
grant select on public.commissions to authenticated;
grant all on public.commissions to service_role;
alter table public.commissions enable row level security;

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  email text not null,
  role public.shop_role not null,
  token uuid not null unique default gen_random_uuid(),
  invited_by uuid,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.invitations(barbershop_id);
grant select, insert, update, delete on public.invitations to authenticated;
grant all on public.invitations to service_role;
alter table public.invitations enable row level security;

-- cross-tenant integrity
create or replace function public.check_same_shop() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if tg_table_name = 'appointments' then
    if not exists(select 1 from clients where id=new.client_id and barbershop_id=new.barbershop_id)
      or not exists(select 1 from memberships where id=new.barber_id and barbershop_id=new.barbershop_id)
      or not exists(select 1 from services where id=new.service_id and barbershop_id=new.barbershop_id) then
      raise exception 'Cross-tenant reference not allowed';
    end if;
  elsif tg_table_name = 'barber_services' then
    if not exists(select 1 from memberships where id=new.membership_id and barbershop_id=new.barbershop_id)
      or not exists(select 1 from services where id=new.service_id and barbershop_id=new.barbershop_id) then
      raise exception 'Cross-tenant reference not allowed';
    end if;
  elsif tg_table_name = 'time_off' then
    if not exists(select 1 from memberships where id=new.membership_id and barbershop_id=new.barbershop_id) then
      raise exception 'Cross-tenant reference not allowed';
    end if;
  elsif tg_table_name = 'payments' then
    if not exists(select 1 from appointments where id=new.appointment_id and barbershop_id=new.barbershop_id) then
      raise exception 'Cross-tenant reference not allowed';
    end if;
  end if;
  return new;
end $$;
create trigger appt_same_shop before insert or update on public.appointments for each row execute function public.check_same_shop();
create trigger bs_same_shop before insert or update on public.barber_services for each row execute function public.check_same_shop();
create trigger to_same_shop before insert or update on public.time_off for each row execute function public.check_same_shop();
create trigger pay_same_shop before insert or update on public.payments for each row execute function public.check_same_shop();

-- commission on completion
create or replace function public.handle_appointment_completed() returns trigger
language plpgsql security definer set search_path=public as $$
declare r numeric;
begin
  if new.status='completed' and (tg_op='INSERT' or old.status is distinct from 'completed') then
    select commission_rate into r from memberships where id=new.barber_id;
    insert into commissions(barbershop_id, appointment_id, membership_id, rate, amount_cents)
    values (new.barbershop_id, new.id, new.barber_id, r, round(new.price_cents * r / 100))
    on conflict (appointment_id) do update set rate=excluded.rate, amount_cents=excluded.amount_cents, membership_id=excluded.membership_id;
  elsif tg_op='UPDATE' and old.status='completed' and new.status<>'completed' then
    delete from commissions where appointment_id=new.id;
  end if;
  return new;
end $$;
create trigger appt_commission after insert or update of status, price_cents, barber_id on public.appointments
  for each row execute function public.handle_appointment_completed();

-- updated_at triggers
create trigger t_upd before update on public.profiles for each row execute function public.set_updated_at();
create trigger t_upd before update on public.barbershops for each row execute function public.set_updated_at();
create trigger t_upd before update on public.memberships for each row execute function public.set_updated_at();
create trigger t_upd before update on public.barbershop_settings for each row execute function public.set_updated_at();
create trigger t_upd before update on public.services for each row execute function public.set_updated_at();
create trigger t_upd before update on public.clients for each row execute function public.set_updated_at();
create trigger t_upd before update on public.appointments for each row execute function public.set_updated_at();

-- ===== RLS policies =====
create policy "own profile read" on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_shop(auth.uid(), id) or public.is_platform_admin(auth.uid()));
create policy "own profile update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "self read" on public.platform_admins for select to authenticated using (user_id = auth.uid());

create policy "shops read" on public.barbershops for select to authenticated
  using (public.is_platform_admin(auth.uid()) or public.is_member(auth.uid(), id));
create policy "shops admin write" on public.barbershops for all to authenticated
  using (public.is_platform_admin(auth.uid())) with check (public.is_platform_admin(auth.uid()));
create policy "shops owner update" on public.barbershops for update to authenticated
  using (public.has_shop_role(auth.uid(), id, 'owner')) with check (public.has_shop_role(auth.uid(), id, 'owner'));

create policy "memberships read" on public.memberships for select to authenticated
  using (user_id = auth.uid() or public.is_member(auth.uid(), barbershop_id) or public.is_platform_admin(auth.uid()));
create policy "memberships manage" on public.memberships for all to authenticated
  using (public.is_platform_admin(auth.uid()) or (public.has_shop_role(auth.uid(), barbershop_id, 'owner') and user_id <> auth.uid()))
  with check (public.is_platform_admin(auth.uid()) or (public.has_shop_role(auth.uid(), barbershop_id, 'owner') and user_id <> auth.uid()));

-- generic: members read, owner writes
create policy "settings read" on public.barbershop_settings for select to authenticated
  using (public.is_member(auth.uid(), barbershop_id) or public.is_platform_admin(auth.uid()));
create policy "settings write" on public.barbershop_settings for update to authenticated
  using (public.has_shop_role(auth.uid(), barbershop_id, 'owner') or public.is_platform_admin(auth.uid()))
  with check (public.has_shop_role(auth.uid(), barbershop_id, 'owner') or public.is_platform_admin(auth.uid()));

create policy "hours read" on public.business_hours for select to authenticated using (public.is_member(auth.uid(), barbershop_id));
create policy "hours write" on public.business_hours for all to authenticated
  using (public.has_shop_role(auth.uid(), barbershop_id, 'owner')) with check (public.has_shop_role(auth.uid(), barbershop_id, 'owner'));

create policy "services read" on public.services for select to authenticated using (public.is_member(auth.uid(), barbershop_id));
create policy "services write" on public.services for all to authenticated
  using (public.has_shop_role(auth.uid(), barbershop_id, 'owner')) with check (public.has_shop_role(auth.uid(), barbershop_id, 'owner'));

create policy "barber_services read" on public.barber_services for select to authenticated using (public.is_member(auth.uid(), barbershop_id));
create policy "barber_services write" on public.barber_services for all to authenticated
  using (public.has_shop_role(auth.uid(), barbershop_id, 'owner')) with check (public.has_shop_role(auth.uid(), barbershop_id, 'owner'));

create policy "clients read" on public.clients for select to authenticated using (public.is_member(auth.uid(), barbershop_id));
create policy "clients insert" on public.clients for insert to authenticated with check (public.is_member(auth.uid(), barbershop_id));
create policy "clients update" on public.clients for update to authenticated
  using (public.is_member(auth.uid(), barbershop_id)) with check (public.is_member(auth.uid(), barbershop_id));
create policy "clients delete" on public.clients for delete to authenticated using (public.has_shop_role(auth.uid(), barbershop_id, 'owner'));

create policy "time_off read" on public.time_off for select to authenticated using (public.is_member(auth.uid(), barbershop_id));
create policy "time_off write" on public.time_off for all to authenticated
  using (public.has_shop_role(auth.uid(), barbershop_id, 'owner') or (public.is_member(auth.uid(), barbershop_id) and membership_id = public.my_membership_id(barbershop_id)))
  with check (public.has_shop_role(auth.uid(), barbershop_id, 'owner') or (public.is_member(auth.uid(), barbershop_id) and membership_id = public.my_membership_id(barbershop_id)));

create policy "appointments read" on public.appointments for select to authenticated
  using (public.has_shop_role(auth.uid(), barbershop_id, 'owner') or (public.is_member(auth.uid(), barbershop_id) and barber_id = public.my_membership_id(barbershop_id)));
create policy "appointments write" on public.appointments for all to authenticated
  using (public.has_shop_role(auth.uid(), barbershop_id, 'owner') or (public.is_member(auth.uid(), barbershop_id) and barber_id = public.my_membership_id(barbershop_id)))
  with check (public.has_shop_role(auth.uid(), barbershop_id, 'owner') or (public.is_member(auth.uid(), barbershop_id) and barber_id = public.my_membership_id(barbershop_id)));

create policy "payments read" on public.payments for select to authenticated
  using (public.has_shop_role(auth.uid(), barbershop_id, 'owner') or exists(select 1 from public.appointments a where a.id = appointment_id and a.barber_id = public.my_membership_id(payments.barbershop_id)));
create policy "payments write" on public.payments for all to authenticated
  using (public.has_shop_role(auth.uid(), barbershop_id, 'owner')) with check (public.has_shop_role(auth.uid(), barbershop_id, 'owner'));

create policy "commissions read" on public.commissions for select to authenticated
  using (public.has_shop_role(auth.uid(), barbershop_id, 'owner') or (public.is_member(auth.uid(), barbershop_id) and membership_id = public.my_membership_id(barbershop_id)));

create policy "invitations read" on public.invitations for select to authenticated
  using (public.has_shop_role(auth.uid(), barbershop_id, 'owner') or public.is_platform_admin(auth.uid()));
create policy "invitations write" on public.invitations for all to authenticated
  using (public.is_platform_admin(auth.uid()) or (public.has_shop_role(auth.uid(), barbershop_id, 'owner') and role = 'barber'))
  with check (public.is_platform_admin(auth.uid()) or (public.has_shop_role(auth.uid(), barbershop_id, 'owner') and role = 'barber'));

-- Accept invitation (token + matching email)
create or replace function public.accept_invitation(_token uuid) returns uuid
language plpgsql security definer set search_path=public as $$
declare inv public.invitations; em text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select email into em from auth.users where id = auth.uid();
  select * into inv from public.invitations where token=_token for update;
  if inv.id is null or inv.accepted_at is not null or inv.expires_at < now() then raise exception 'Convite inválido ou expirado'; end if;
  if lower(inv.email) <> lower(em) then raise exception 'Este convite pertence a outro e-mail'; end if;
  insert into public.memberships(user_id, barbershop_id, role) values (auth.uid(), inv.barbershop_id, inv.role)
    on conflict (user_id, barbershop_id) do update set role=excluded.role, active=true;
  update public.invitations set accepted_at=now() where id=inv.id;
  return inv.barbershop_id;
end $$;
revoke execute on function public.accept_invitation(uuid) from public, anon;
grant execute on function public.accept_invitation(uuid) to authenticated;
