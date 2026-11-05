-- Contact fields on barbershops (logo stays in barbershop_settings.logo_url)
alter table public.barbershops
  add column if not exists address text check (address is null or char_length(address) <= 300),
  add column if not exists phone text check (phone is null or phone ~ '^[0-9]{10,13}$'),
  add column if not exists whatsapp text check (whatsapp is null or whatsapp ~ '^[0-9]{10,13}$'),
  add column if not exists email text check (email is null or char_length(email) <= 255);

-- Only platform admins may change status/plan (owners can still edit other fields)
create or replace function public.protect_shop_admin_fields() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null and not public.is_platform_admin(auth.uid())
     and (new.status is distinct from old.status or new.plan is distinct from old.plan) then
    raise exception 'Apenas o Superadmin pode alterar status ou plano da barbearia';
  end if;
  new.updated_at = now();
  return new;
end $$;
drop trigger if exists barbershops_protect_admin_fields on public.barbershops;
create trigger barbershops_protect_admin_fields before update on public.barbershops
  for each row execute function public.protect_shop_admin_fields();

-- Superadmin: find an existing account by e-mail
create or replace function public.admin_find_user(_email text) returns uuid
language plpgsql stable security definer set search_path=public as $$
declare uid uuid;
begin
  if not public.is_platform_admin(auth.uid()) then raise exception 'Acesso negado'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(_email)) limit 1;
  return uid;
end $$;
revoke execute on function public.admin_find_user(text) from public, anon;
grant execute on function public.admin_find_user(text) to authenticated;

-- Superadmin: create barbershop + settings + default hours + owner membership atomically
create or replace function public.admin_create_barbershop(
  _name text, _slug text, _status public.shop_status, _address text, _phone text,
  _whatsapp text, _email text, _owner_id uuid
) returns uuid
language plpgsql security definer set search_path=public as $$
declare sid uuid; d int;
begin
  if not public.is_platform_admin(auth.uid()) then raise exception 'Acesso negado'; end if;
  if _owner_id is null or not exists(select 1 from auth.users where id = _owner_id) then
    raise exception 'Proprietário inválido';
  end if;
  if public.is_platform_admin(_owner_id) then
    raise exception 'Este e-mail pertence a um Superadmin e não pode ser proprietário';
  end if;
  if exists(select 1 from public.barbershops where slug = _slug) then
    raise exception 'Este identificador (slug) já está em uso';
  end if;

  insert into public.barbershops(name, slug, status, address, phone, whatsapp, email)
  values (trim(_name), _slug, coalesce(_status, 'active'), nullif(trim(_address), ''),
          nullif(_phone, ''), nullif(_whatsapp, ''), nullif(lower(trim(_email)), ''))
  returning id into sid;
  -- barbershop_settings row is created by the barbershop_default_settings trigger

  for d in 0..6 loop
    insert into public.business_hours(barbershop_id, weekday, opens_at, closes_at, closed)
    values (sid, d, case when d = 0 then null else time '09:00' end,
            case when d = 0 then null else time '19:00' end, d = 0);
  end loop;

  insert into public.memberships(user_id, barbershop_id, role)
  values (_owner_id, sid, 'owner')
  on conflict (user_id, barbershop_id) do update set role = 'owner', active = true;

  return sid;
end $$;
revoke execute on function public.admin_create_barbershop(text, text, public.shop_status, text, text, text, text, uuid) from public, anon;
grant execute on function public.admin_create_barbershop(text, text, public.shop_status, text, text, text, text, uuid) to authenticated;

-- Superadmin: list barbershops with owner info
create or replace function public.admin_list_barbershops()
returns table(id uuid, name text, slug text, status public.shop_status, created_at timestamptz,
              owner_id uuid, owner_name text, owner_email text, owner_activated boolean)
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.is_platform_admin(auth.uid()) then raise exception 'Acesso negado'; end if;
  return query
    select b.id, b.name, b.slug, b.status, b.created_at,
           o.user_id, p.full_name, u.email::text, (u.last_sign_in_at is not null)
    from public.barbershops b
    left join lateral (
      select m.user_id from public.memberships m
      where m.barbershop_id = b.id and m.role = 'owner' and m.active
      order by m.created_at limit 1
    ) o on true
    left join public.profiles p on p.id = o.user_id
    left join auth.users u on u.id = o.user_id
    order by b.created_at desc;
end $$;
revoke execute on function public.admin_list_barbershops() from public, anon;
grant execute on function public.admin_list_barbershops() to authenticated;

-- Superadmin: full detail of one barbershop
create or replace function public.admin_get_barbershop(_id uuid) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare res jsonb;
begin
  if not public.is_platform_admin(auth.uid()) then raise exception 'Acesso negado'; end if;
  select jsonb_build_object(
    'shop', to_jsonb(b),
    'settings', (select to_jsonb(s) from public.barbershop_settings s where s.barbershop_id = b.id),
    'owners', coalesce((
      select jsonb_agg(jsonb_build_object(
        'membership_id', m.id, 'user_id', m.user_id, 'active', m.active,
        'full_name', p.full_name, 'email', u.email,
        'activated', u.last_sign_in_at is not null, 'invited_at', u.invited_at,
        'last_sign_in_at', u.last_sign_in_at) order by m.created_at)
      from public.memberships m
      left join public.profiles p on p.id = m.user_id
      left join auth.users u on u.id = m.user_id
      where m.barbershop_id = b.id and m.role = 'owner'), '[]'::jsonb),
    'counts', jsonb_build_object(
      'barbers', (select count(*) from public.memberships m where m.barbershop_id = b.id and m.role = 'barber' and m.active),
      'services', (select count(*) from public.services sv where sv.barbershop_id = b.id),
      'clients', (select count(*) from public.clients c where c.barbershop_id = b.id)),
    'hours', coalesce((select jsonb_agg(to_jsonb(h) order by h.weekday) from public.business_hours h where h.barbershop_id = b.id), '[]'::jsonb)
  ) into res
  from public.barbershops b where b.id = _id;
  return res;
end $$;
revoke execute on function public.admin_get_barbershop(uuid) from public, anon;
grant execute on function public.admin_get_barbershop(uuid) to authenticated;

-- Public site data (only active shops, only safe columns)
create or replace function public.public_barbershop(_slug text) returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object(
    'name', b.name, 'slug', b.slug, 'address', b.address, 'phone', b.phone,
    'whatsapp', b.whatsapp, 'email', b.email,
    'logo_url', s.logo_url, 'primary_color', s.primary_color, 'secondary_color', s.secondary_color,
    'hours', coalesce((select jsonb_agg(jsonb_build_object('weekday', h.weekday, 'opens_at', h.opens_at,
                'closes_at', h.closes_at, 'closed', h.closed) order by h.weekday)
              from public.business_hours h where h.barbershop_id = b.id), '[]'::jsonb),
    'services', coalesce((select jsonb_agg(jsonb_build_object('name', sv.name, 'description', sv.description,
                'price_cents', sv.price_cents, 'duration_min', sv.duration_min) order by sv.name)
              from public.services sv where sv.barbershop_id = b.id and sv.active), '[]'::jsonb)
  )
  from public.barbershops b
  left join public.barbershop_settings s on s.barbershop_id = b.id
  where b.slug = _slug and b.status = 'active'
$$;
grant execute on function public.public_barbershop(text) to anon, authenticated;

-- Logo storage policies (bucket: barbershop-logos, folder = barbershop id)
create policy "logos write" on storage.objects for insert to authenticated
  with check (bucket_id = 'barbershop-logos' and (
    public.is_platform_admin(auth.uid()) or exists(
      select 1 from public.memberships m join public.barbershops b on b.id = m.barbershop_id
      where m.user_id = auth.uid() and m.role = 'owner' and m.active and b.status = 'active'
        and m.barbershop_id::text = (storage.foldername(name))[1])));
create policy "logos update" on storage.objects for update to authenticated
  using (bucket_id = 'barbershop-logos' and (
    public.is_platform_admin(auth.uid()) or exists(
      select 1 from public.memberships m join public.barbershops b on b.id = m.barbershop_id
      where m.user_id = auth.uid() and m.role = 'owner' and m.active and b.status = 'active'
        and m.barbershop_id::text = (storage.foldername(name))[1])));
create policy "logos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'barbershop-logos' and (
    public.is_platform_admin(auth.uid()) or exists(
      select 1 from public.memberships m join public.barbershops b on b.id = m.barbershop_id
      where m.user_id = auth.uid() and m.role = 'owner' and m.active and b.status = 'active'
        and m.barbershop_id::text = (storage.foldername(name))[1])));
