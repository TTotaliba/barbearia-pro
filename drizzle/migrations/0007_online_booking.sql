-- ===================== Professional schedules =====================
create table public.barber_settings (
  membership_id uuid primary key references public.memberships(id) on delete cascade,
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  slot_minutes int not null default 30 check (slot_minutes between 5 and 240),
  accepts_bookings boolean not null default true,
  updated_at timestamptz not null default now()
);
create index on public.barber_settings(barbershop_id);
grant select, update on public.barber_settings to authenticated;
grant all on public.barber_settings to service_role;
alter table public.barber_settings enable row level security;

create table public.barber_availability (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  membership_id uuid not null references public.memberships(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  break_start time,
  break_end time,
  unique (membership_id, weekday),
  check (end_time > start_time),
  check ((break_start is null) = (break_end is null)),
  check (break_start is null or (break_start > start_time and break_end > break_start and break_end < end_time))
);
create index on public.barber_availability(barbershop_id);
grant select, insert, update, delete on public.barber_availability to authenticated;
grant all on public.barber_availability to service_role;
alter table public.barber_availability enable row level security;

create table public.barber_date_overrides (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  membership_id uuid not null references public.memberships(id) on delete cascade,
  date date not null,
  start_time time not null,
  end_time time not null,
  note text check (note is null or char_length(note) <= 120),
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);
create index on public.barber_date_overrides(membership_id, date);
create index on public.barber_date_overrides(barbershop_id);
grant select, insert, update, delete on public.barber_date_overrides to authenticated;
grant all on public.barber_date_overrides to service_role;
alter table public.barber_date_overrides enable row level security;

alter table public.time_off add constraint time_off_reason_len check (reason is null or char_length(reason) <= 120);
create index if not exists time_off_membership_starts_idx on public.time_off(membership_id, starts_at);

create or replace function public.check_membership_shop() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if not exists(select 1 from public.memberships where id = new.membership_id and barbershop_id = new.barbershop_id) then
    raise exception 'Cross-tenant reference not allowed';
  end if;
  return new;
end $$;
create trigger bset_same_shop before insert or update on public.barber_settings for each row execute function public.check_membership_shop();
create trigger bav_same_shop before insert or update on public.barber_availability for each row execute function public.check_membership_shop();
create trigger bdo_same_shop before insert or update on public.barber_date_overrides for each row execute function public.check_membership_shop();
create trigger t_upd before update on public.barber_settings for each row execute function public.set_updated_at();

create policy "barber_settings read" on public.barber_settings for select to authenticated
  using (public.is_member(auth.uid(), barbershop_id));
create policy "barber_settings write" on public.barber_settings for update to authenticated
  using (public.has_shop_role(auth.uid(), barbershop_id, 'owner') or (public.is_member(auth.uid(), barbershop_id) and membership_id = public.my_membership_id(barbershop_id)))
  with check (public.has_shop_role(auth.uid(), barbershop_id, 'owner') or (public.is_member(auth.uid(), barbershop_id) and membership_id = public.my_membership_id(barbershop_id)));

create policy "availability read" on public.barber_availability for select to authenticated
  using (public.is_member(auth.uid(), barbershop_id));
create policy "availability write" on public.barber_availability for all to authenticated
  using (public.has_shop_role(auth.uid(), barbershop_id, 'owner') or (public.is_member(auth.uid(), barbershop_id) and membership_id = public.my_membership_id(barbershop_id)))
  with check (public.has_shop_role(auth.uid(), barbershop_id, 'owner') or (public.is_member(auth.uid(), barbershop_id) and membership_id = public.my_membership_id(barbershop_id)));

create policy "overrides read" on public.barber_date_overrides for select to authenticated
  using (public.is_member(auth.uid(), barbershop_id));
create policy "overrides write" on public.barber_date_overrides for all to authenticated
  using (public.has_shop_role(auth.uid(), barbershop_id, 'owner') or (public.is_member(auth.uid(), barbershop_id) and membership_id = public.my_membership_id(barbershop_id)))
  with check (public.has_shop_role(auth.uid(), barbershop_id, 'owner') or (public.is_member(auth.uid(), barbershop_id) and membership_id = public.my_membership_id(barbershop_id)));

-- Every membership gets professional settings; barbers start accepting bookings with the shop hours.
create or replace function public.init_professional() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  insert into public.barber_settings(membership_id, barbershop_id, accepts_bookings)
  values (new.id, new.barbershop_id, new.role = 'barber') on conflict do nothing;
  insert into public.barber_availability(barbershop_id, membership_id, weekday, start_time, end_time)
  select new.barbershop_id, new.id, h.weekday, h.opens_at, h.closes_at
  from public.business_hours h
  where h.barbershop_id = new.barbershop_id and not h.closed and h.opens_at is not null and h.closes_at > h.opens_at
  on conflict do nothing;
  return new;
end $$;
create trigger membership_init_professional after insert on public.memberships for each row execute function public.init_professional();

insert into public.barber_settings(membership_id, barbershop_id, accepts_bookings)
select m.id, m.barbershop_id, m.role = 'barber' from public.memberships m on conflict do nothing;
insert into public.barber_availability(barbershop_id, membership_id, weekday, start_time, end_time)
select m.barbershop_id, m.id, h.weekday, h.opens_at, h.closes_at
from public.memberships m join public.business_hours h on h.barbershop_id = m.barbershop_id
where not h.closed and h.opens_at is not null and h.closes_at > h.opens_at
on conflict do nothing;

-- ===================== Appointments =====================
alter table public.appointments
  add column service_name text,
  add column client_name text,
  add column code text,
  add column public_token uuid not null default gen_random_uuid(),
  add column source text not null default 'staff' check (source in ('online', 'staff'));
create unique index appointments_public_token_key on public.appointments(public_token);
create unique index appointments_shop_code_key on public.appointments(barbershop_id, code);
create index appointments_barber_starts_idx on public.appointments(barber_id, starts_at);

-- Pending/confirmed/cancel-requested/completed keep the slot; cancelled and no-show free it.
alter table public.appointments drop constraint appointments_barber_id_tstzrange_excl;
alter table public.appointments add constraint appointments_no_overlap
  exclude using gist (barber_id with =, tstzrange(starts_at, ends_at) with &&)
  where (status not in ('cancelled', 'no_show'));

create or replace function public.gen_booking_code() returns text
language plpgsql volatile set search_path=public as $$
declare chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; r text := ''; i int;
begin
  for i in 1..6 loop r := r || substr(chars, 1 + floor(random() * length(chars))::int, 1); end loop;
  return r;
end $$;

-- Snapshot service name/price and client name; slot end comes from the professional's interval.
create or replace function public.appointment_defaults() returns trigger
language plpgsql security definer set search_path=public as $$
declare s public.services; c text;
begin
  select * into s from public.services where id = new.service_id;
  new.service_name := coalesce(new.service_name, s.name);
  new.price_cents := coalesce(new.price_cents, s.price_cents);
  if new.client_name is null then
    new.client_name := (select name from public.clients where id = new.client_id);
  end if;
  if new.ends_at is null then
    new.ends_at := new.starts_at + make_interval(mins => coalesce((select slot_minutes from public.barber_settings where membership_id = new.barber_id), 30));
  end if;
  if new.code is null then
    loop
      c := public.gen_booking_code();
      exit when not exists(select 1 from public.appointments where barbershop_id = new.barbershop_id and code = c);
    end loop;
    new.code := c;
  end if;
  return new;
end $$;
create trigger appointment_defaults before insert on public.appointments for each row execute function public.appointment_defaults();

-- All appointment writes go through the RPCs below (explicit authorization + atomic checks).
revoke insert, update, delete on public.appointments from authenticated;

-- Barbers only see clients they attend; owners see all.
drop policy "clients read" on public.clients;
create policy "clients read" on public.clients for select to authenticated
  using (public.has_shop_role(auth.uid(), barbershop_id, 'owner')
    or (public.is_member(auth.uid(), barbershop_id) and exists(
      select 1 from public.appointments a where a.client_id = clients.id and a.barber_id = public.my_membership_id(clients.barbershop_id))));
drop policy "clients update" on public.clients;
create policy "clients update" on public.clients for update to authenticated
  using (public.has_shop_role(auth.uid(), barbershop_id, 'owner')
    or (public.is_member(auth.uid(), barbershop_id) and exists(
      select 1 from public.appointments a where a.client_id = clients.id and a.barber_id = public.my_membership_id(clients.barbershop_id))))
  with check (public.is_member(auth.uid(), barbershop_id));

-- ===================== Slot engine =====================
create or replace function public._free_slots(_membership uuid, _from date, _to date, _ignore uuid default null)
returns table(slot_start timestamptz, slot_end timestamptz)
language plpgsql stable security definer set search_path=public as $$
declare v_tz text; v_step interval;
begin
  select coalesce(st.timezone, 'America/Sao_Paulo'), make_interval(mins => coalesce(bs.slot_minutes, 30))
    into v_tz, v_step
  from public.memberships m
  join public.barbershops b on b.id = m.barbershop_id and b.status = 'active'
  left join public.barber_settings bs on bs.membership_id = m.id
  left join public.barbershop_settings st on st.barbershop_id = m.barbershop_id
  where m.id = _membership and m.active;
  if v_tz is null or _to < _from then return; end if;
  if _to - _from > 62 then raise exception 'Período muito longo'; end if;

  return query
  with days as (
    select gs::date as d from generate_series(_from::timestamp, _to::timestamp, interval '1 day') gs
  ),
  ranges as (
    select o.date as d, o.start_time as s, o.end_time as e
      from public.barber_date_overrides o
      where o.membership_id = _membership and o.date between _from and _to
    union all
    select dd.d, a.start_time, coalesce(a.break_start, a.end_time)
      from days dd join public.barber_availability a on a.membership_id = _membership and a.weekday = extract(dow from dd.d)::int
      where not exists(select 1 from public.barber_date_overrides o where o.membership_id = _membership and o.date = dd.d)
    union all
    select dd.d, a.break_end, a.end_time
      from days dd join public.barber_availability a on a.membership_id = _membership and a.weekday = extract(dow from dd.d)::int
      where a.break_end is not null
        and not exists(select 1 from public.barber_date_overrides o where o.membership_id = _membership and o.date = dd.d)
  ),
  slots as (
    select (gs at time zone v_tz) as ss, (gs at time zone v_tz) + v_step as se
    from ranges r, generate_series(r.d + r.s, r.d + r.e - v_step, v_step) gs
  )
  select distinct sl.ss, sl.se from slots sl
  where sl.ss > now()
    and not exists(select 1 from public.time_off t
                   where t.membership_id = _membership and t.starts_at < sl.se and t.ends_at > sl.ss)
    and not exists(select 1 from public.appointments ap
                   where ap.barber_id = _membership and ap.status not in ('cancelled', 'no_show')
                     and (_ignore is null or ap.id <> _ignore)
                     and ap.starts_at < sl.se and ap.ends_at > sl.ss)
  order by 1;
end $$;
revoke execute on function public._free_slots(uuid, date, date, uuid) from public, anon, authenticated;

create or replace function public._appointment_public_json(_id uuid) returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object(
    'code', a.code, 'token', a.public_token, 'status', a.status,
    'starts_at', a.starts_at, 'ends_at', a.ends_at,
    'client_name', a.client_name, 'service_name', a.service_name, 'price_cents', a.price_cents,
    'professional', coalesce(nullif(btrim(p.full_name), ''), 'Profissional'),
    'shop', jsonb_build_object('name', b.name, 'slug', b.slug, 'whatsapp', b.whatsapp, 'phone', b.phone,
                               'timezone', coalesce(st.timezone, 'America/Sao_Paulo'))
  )
  from public.appointments a
  join public.barbershops b on b.id = a.barbershop_id
  left join public.barbershop_settings st on st.barbershop_id = a.barbershop_id
  join public.memberships m on m.id = a.barber_id
  left join public.profiles p on p.id = m.user_id
  where a.id = _id
$$;
revoke execute on function public._appointment_public_json(uuid) from public, anon, authenticated;

create or replace function public.shop_has_online_booking(_shop uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.services s where s.barbershop_id = _shop and s.active)
     and exists(
       select 1 from public.memberships m
       join public.barber_settings bs on bs.membership_id = m.id and bs.accepts_bookings
       where m.barbershop_id = _shop and m.active
         and (exists(select 1 from public.barber_availability a where a.membership_id = m.id)
              or exists(select 1 from public.barber_date_overrides o where o.membership_id = m.id and o.date >= current_date)))
$$;
revoke execute on function public.shop_has_online_booking(uuid) from public, anon;
grant execute on function public.shop_has_online_booking(uuid) to authenticated;

-- ===================== Public booking (no account) =====================
create or replace function public.public_booking_options(_slug text) returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object(
    'timezone', coalesce(st.timezone, 'America/Sao_Paulo'),
    'services', coalesce((select jsonb_agg(jsonb_build_object('id', sv.id, 'name', sv.name, 'description', sv.description,
                  'price_cents', sv.price_cents) order by sv.created_at, sv.name)
                from public.services sv where sv.barbershop_id = b.id and sv.active), '[]'::jsonb),
    'professionals', coalesce((select jsonb_agg(jsonb_build_object('id', m.id,
                  'name', coalesce(nullif(btrim(p.full_name), ''), 'Profissional')) order by p.full_name)
                from public.memberships m
                join public.barber_settings bs on bs.membership_id = m.id and bs.accepts_bookings
                left join public.profiles p on p.id = m.user_id
                where m.barbershop_id = b.id and m.active
                  and (exists(select 1 from public.barber_availability a where a.membership_id = m.id)
                       or exists(select 1 from public.barber_date_overrides o where o.membership_id = m.id and o.date >= current_date))), '[]'::jsonb)
  )
  from public.barbershops b
  left join public.barbershop_settings st on st.barbershop_id = b.id
  where b.slug = lower(_slug) and b.status = 'active'
$$;
grant execute on function public.public_booking_options(text) to anon, authenticated;

create or replace function public.public_available_slots(_slug text, _professional uuid, _from date, _to date)
returns table(slot_start timestamptz)
language plpgsql stable security definer set search_path=public as $$
declare v_shop uuid;
begin
  select id into v_shop from public.barbershops where slug = lower(_slug) and status = 'active';
  if v_shop is null or _to < _from then return; end if;
  if _to - _from > 45 then raise exception 'Período muito longo'; end if;
  return query
    select distinct f.slot_start
    from public.memberships m
    join public.barber_settings bs on bs.membership_id = m.id and bs.accepts_bookings
    cross join lateral public._free_slots(m.id, _from, _to) f
    where m.barbershop_id = v_shop and m.active and (_professional is null or m.id = _professional)
    order by 1;
end $$;
grant execute on function public.public_available_slots(text, uuid, date, date) to anon, authenticated;

create or replace function public.public_book_appointment(
  _slug text, _service uuid, _professional uuid, _starts_at timestamptz, _name text, _phone text
) returns jsonb
language plpgsql volatile security definer set search_path=public as $$
declare
  v_shop uuid; v_tz text; v_day date; v_barber uuid; v_end timestamptz; v_client uuid; v_id uuid;
  v_name text := btrim(regexp_replace(coalesce(_name, ''), '\s+', ' ', 'g'));
  v_phone text := regexp_replace(coalesce(_phone, ''), '\D', '', 'g');
begin
  select b.id, coalesce(st.timezone, 'America/Sao_Paulo') into v_shop, v_tz
  from public.barbershops b left join public.barbershop_settings st on st.barbershop_id = b.id
  where b.slug = lower(_slug) and b.status = 'active';
  if v_shop is null then raise exception 'Barbearia indisponível.'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 100 then raise exception 'Informe seu nome (2 a 100 caracteres).'; end if;
  if v_phone !~ '^[0-9]{10,13}$' then raise exception 'Informe um telefone válido com DDD.'; end if;
  if not exists(select 1 from public.services where id = _service and barbershop_id = v_shop and active) then
    raise exception 'Serviço indisponível.';
  end if;
  if _starts_at is null or _starts_at <= now() then raise exception 'Escolha um horário futuro.'; end if;

  -- Serialize bookings of this shop: the availability check and the insert happen atomically.
  perform pg_advisory_xact_lock(hashtextextended('booking:' || v_shop::text, 0));

  if (select count(*) from public.appointments a join public.clients c on c.id = a.client_id
      where a.barbershop_id = v_shop and c.phone = v_phone and a.starts_at > now()
        and a.status in ('scheduled', 'confirmed', 'cancel_requested')) >= 3 then
    raise exception 'Este telefone já possui 3 agendamentos futuros. Fale com a barbearia.';
  end if;

  v_day := (_starts_at at time zone v_tz)::date;
  select m.id, f.slot_end into v_barber, v_end
  from public.memberships m
  join public.barber_settings bs on bs.membership_id = m.id and bs.accepts_bookings
  cross join lateral public._free_slots(m.id, v_day, v_day) f
  where m.barbershop_id = v_shop and m.active and (_professional is null or m.id = _professional)
    and f.slot_start = _starts_at
  order by
    (select count(*) from public.appointments a where a.barber_id = m.id and a.status not in ('cancelled', 'no_show')
       and (a.starts_at at time zone v_tz)::date = v_day),
    (select count(*) from public.appointments a where a.barber_id = m.id and a.status not in ('cancelled', 'no_show')
       and a.starts_at >= now() - interval '30 days'),
    random()
  limit 1;
  if v_barber is null then raise exception 'Este horário não está mais disponível. Escolha outro horário.'; end if;

  select id into v_client from public.clients where barbershop_id = v_shop and phone = v_phone order by created_at limit 1;
  if v_client is null then
    insert into public.clients(barbershop_id, name, phone) values (v_shop, v_name, v_phone) returning id into v_client;
  end if;

  insert into public.appointments(barbershop_id, client_id, barber_id, service_id, starts_at, ends_at, status, source, client_name)
  values (v_shop, v_client, v_barber, _service, _starts_at, v_end, 'scheduled', 'online', v_name)
  returning id into v_id;

  return public._appointment_public_json(v_id);
exception when exclusion_violation then
  raise exception 'Este horário não está mais disponível. Escolha outro horário.';
end $$;
grant execute on function public.public_book_appointment(text, uuid, uuid, timestamptz, text, text) to anon, authenticated;

create or replace function public.public_appointment(_token uuid) returns jsonb
language sql stable security definer set search_path=public as $$
  select public._appointment_public_json(a.id)
  from public.appointments a join public.barbershops b on b.id = a.barbershop_id
  where a.public_token = _token and b.status = 'active'
$$;
grant execute on function public.public_appointment(uuid) to anon, authenticated;

-- The client can only *request* cancellation; staff cancels in the panel.
create or replace function public.public_request_cancellation(_token uuid) returns jsonb
language plpgsql volatile security definer set search_path=public as $$
declare a public.appointments;
begin
  select * into a from public.appointments where public_token = _token for update;
  if a.id is null then raise exception 'Agendamento não encontrado.'; end if;
  if a.status = 'cancel_requested' then return public._appointment_public_json(a.id); end if;
  if a.status not in ('scheduled', 'confirmed') or a.starts_at <= now() then
    raise exception 'Este agendamento não pode mais ter o cancelamento solicitado pelo site.';
  end if;
  update public.appointments set status = 'cancel_requested' where id = a.id;
  return public._appointment_public_json(a.id);
end $$;
grant execute on function public.public_request_cancellation(uuid) to anon, authenticated;

-- ===================== Staff (owner / barber) =====================
create or replace function public.shop_professionals(_shop uuid)
returns table(id uuid, user_id uuid, name text, role public.shop_role, active boolean, accepts_bookings boolean, slot_minutes int)
language plpgsql stable security definer set search_path=public as $$
begin
  if not (public.is_member(auth.uid(), _shop) or public.is_platform_admin(auth.uid())) then raise exception 'Acesso negado'; end if;
  return query
    select m.id, m.user_id, coalesce(nullif(btrim(p.full_name), ''), 'Profissional'), m.role, m.active,
           coalesce(bs.accepts_bookings, false), coalesce(bs.slot_minutes, 30)
    from public.memberships m
    left join public.profiles p on p.id = m.user_id
    left join public.barber_settings bs on bs.membership_id = m.id
    where m.barbershop_id = _shop
    order by m.role, p.full_name;
end $$;
revoke execute on function public.shop_professionals(uuid) from public, anon;
grant execute on function public.shop_professionals(uuid) to authenticated;

create or replace function public.shop_team(_shop uuid) returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.has_shop_role(auth.uid(), _shop, 'owner') then raise exception 'Acesso negado'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', m.id, 'user_id', m.user_id, 'role', m.role, 'active', m.active,
      'name', coalesce(nullif(btrim(p.full_name), ''), 'Profissional'), 'email', u.email,
      'activated', u.last_sign_in_at is not null, 'invited_at', u.invited_at,
      'accepts_bookings', coalesce(bs.accepts_bookings, false), 'slot_minutes', coalesce(bs.slot_minutes, 30),
      'is_me', m.user_id = auth.uid()
    ) order by m.role desc, p.full_name)
    from public.memberships m
    left join public.profiles p on p.id = m.user_id
    left join auth.users u on u.id = m.user_id
    left join public.barber_settings bs on bs.membership_id = m.id
    where m.barbershop_id = _shop), '[]'::jsonb);
end $$;
revoke execute on function public.shop_team(uuid) from public, anon;
grant execute on function public.shop_team(uuid) to authenticated;

-- Used only by server functions (service role) to invite barbers by e-mail.
create or replace function public.service_find_user(_email text) returns uuid
language sql stable security definer set search_path=public as $$
  select id from auth.users where lower(email) = lower(btrim(_email)) limit 1
$$;
revoke execute on function public.service_find_user(text) from public, anon, authenticated;
grant execute on function public.service_find_user(text) to service_role;

create or replace function public._can_manage_appointment(a public.appointments) returns boolean
language sql stable security definer set search_path=public as $$
  select public.has_shop_role(auth.uid(), a.barbershop_id, 'owner')
      or (public.is_member(auth.uid(), a.barbershop_id) and a.barber_id = public.my_membership_id(a.barbershop_id))
$$;
revoke execute on function public._can_manage_appointment(public.appointments) from public, anon, authenticated;

create or replace function public.staff_free_slots(_professional uuid, _from date, _to date)
returns table(slot_start timestamptz, slot_end timestamptz)
language plpgsql stable security definer set search_path=public as $$
declare v_shop uuid;
begin
  select barbershop_id into v_shop from public.memberships where id = _professional;
  if v_shop is null or not (public.has_shop_role(auth.uid(), v_shop, 'owner')
      or (public.is_member(auth.uid(), v_shop) and _professional = public.my_membership_id(v_shop))) then
    raise exception 'Acesso negado';
  end if;
  return query select f.slot_start, f.slot_end from public._free_slots(_professional, _from, _to) f;
end $$;
revoke execute on function public.staff_free_slots(uuid, date, date) from public, anon;
grant execute on function public.staff_free_slots(uuid, date, date) to authenticated;

create or replace function public.staff_set_appointment_status(_id uuid, _status public.appointment_status) returns void
language plpgsql volatile security definer set search_path=public as $$
declare a public.appointments; v_tz text;
begin
  select * into a from public.appointments where id = _id for update;
  if a.id is null or not public._can_manage_appointment(a) then raise exception 'Agendamento não encontrado'; end if;
  if _status = 'cancel_requested' then raise exception 'Somente o cliente pode solicitar cancelamento'; end if;
  if a.status = _status then return; end if;
  select coalesce(timezone, 'America/Sao_Paulo') into v_tz from public.barbershop_settings where barbershop_id = a.barbershop_id;
  if _status in ('completed', 'no_show') and (a.starts_at at time zone v_tz)::date > (now() at time zone v_tz)::date then
    raise exception 'Só é possível concluir ou marcar falta no dia do atendimento ou depois.';
  end if;
  if a.status in ('cancelled', 'no_show') and _status in ('scheduled', 'confirmed') and a.starts_at <= now() then
    raise exception 'Não é possível reativar um agendamento que já passou.';
  end if;
  update public.appointments set status = _status where id = _id;
exception when exclusion_violation then
  raise exception 'Este horário já foi ocupado por outro agendamento.';
end $$;
revoke execute on function public.staff_set_appointment_status(uuid, public.appointment_status) from public, anon;
grant execute on function public.staff_set_appointment_status(uuid, public.appointment_status) to authenticated;

create or replace function public.staff_reschedule_appointment(_id uuid, _starts_at timestamptz, _professional uuid) returns void
language plpgsql volatile security definer set search_path=public as $$
declare a public.appointments; v_tz text; v_day date; v_end timestamptz;
begin
  select * into a from public.appointments where id = _id for update;
  if a.id is null or not public._can_manage_appointment(a) then raise exception 'Agendamento não encontrado'; end if;
  if a.status not in ('scheduled', 'confirmed', 'cancel_requested') then
    raise exception 'Só é possível remarcar agendamentos pendentes ou confirmados.';
  end if;
  if _professional <> a.barber_id and not public.has_shop_role(auth.uid(), a.barbershop_id, 'owner') then
    raise exception 'Apenas o dono pode transferir para outro profissional.';
  end if;
  if not exists(select 1 from public.memberships where id = _professional and barbershop_id = a.barbershop_id and active) then
    raise exception 'Profissional inválido';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('booking:' || a.barbershop_id::text, 0));
  select coalesce(timezone, 'America/Sao_Paulo') into v_tz from public.barbershop_settings where barbershop_id = a.barbershop_id;
  v_day := (_starts_at at time zone v_tz)::date;
  select f.slot_end into v_end from public._free_slots(_professional, v_day, v_day, _id) f where f.slot_start = _starts_at;
  if v_end is null then raise exception 'Horário indisponível para este profissional.'; end if;
  update public.appointments
     set starts_at = _starts_at, ends_at = v_end, barber_id = _professional,
         status = case when a.status = 'cancel_requested' then 'confirmed'::public.appointment_status else a.status end
   where id = _id;
exception when exclusion_violation then
  raise exception 'Este horário já foi ocupado por outro agendamento.';
end $$;
revoke execute on function public.staff_reschedule_appointment(uuid, timestamptz, uuid) from public, anon;
grant execute on function public.staff_reschedule_appointment(uuid, timestamptz, uuid) to authenticated;

-- ===================== Public site: online booking flag =====================
create or replace function public.public_barbershop(_slug text) returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object(
    'name', b.name, 'slug', b.slug, 'address', b.address, 'phone', b.phone,
    'whatsapp', b.whatsapp, 'email', b.email,
    'logo_url', s.logo_url, 'primary_color', s.primary_color, 'secondary_color', s.secondary_color,
    'timezone', s.timezone, 'site', coalesce(s.site_content, '{}'::jsonb),
    'hours', coalesce((select jsonb_agg(jsonb_build_object('weekday', h.weekday, 'opens_at', h.opens_at,
                'closes_at', h.closes_at, 'closed', h.closed) order by h.weekday)
              from public.business_hours h where h.barbershop_id = b.id), '[]'::jsonb),
    'services', coalesce((select jsonb_agg(jsonb_build_object('name', sv.name, 'description', sv.description,
                'price_cents', sv.price_cents, 'duration_min', sv.duration_min) order by sv.created_at, sv.name)
              from public.services sv where sv.barbershop_id = b.id and sv.active), '[]'::jsonb),
    'online_booking', public.shop_has_online_booking(b.id)
  )
  from public.barbershops b
  left join public.barbershop_settings s on s.barbershop_id = b.id
  where b.slug = _slug and b.status = 'active'
$$;