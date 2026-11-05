-- Published site content + pending draft (preview before publishing)
alter table public.barbershop_settings
  add column if not exists site_content jsonb not null default '{}'::jsonb,
  add column if not exists site_draft jsonb,
  add column if not exists site_published_at timestamptz;

-- Slugs become top-level public URLs (/<slug>): block app paths
create or replace function public.is_reserved_slug(_slug text) returns boolean
language sql immutable set search_path=public as $$
  select lower(_slug) = any(array['admin','api','app','assets','auth','b','barberpro','cadastro','convite',
    'dashboard','definir-senha','entrar','favicon','login','painel','perfil','reset-password','robots',
    'sitemap','static','www'])
$$;
alter table public.barbershops drop constraint if exists barbershops_slug_not_reserved;
alter table public.barbershops add constraint barbershops_slug_not_reserved check (not public.is_reserved_slug(slug));

-- All storage paths referenced by a site content/draft document
create or replace function public.site_image_paths(_c jsonb) returns setof text
language sql immutable set search_path=public as $$
  select v from (
    select _c->>'hero_image' as v
    union all select _c->>'about_image'
    union all select _c->>'logo_url'
    union all select g->>'path' from jsonb_array_elements(
      case when jsonb_typeof(_c->'gallery') = 'array' then _c->'gallery' else '[]'::jsonb end) g
    union all select t->>'photo' from jsonb_array_elements(
      case when jsonb_typeof(_c->'team') = 'array' then _c->'team' else '[]'::jsonb end) t
  ) s where v is not null and v <> ''
$$;

-- Colors must be hex; every image must live in this shop's own storage folder
create or replace function public.validate_site_settings() returns trigger
language plpgsql set search_path=public as $$
declare p text;
begin
  if new.primary_color !~ '^#[0-9a-fA-F]{6}$' or new.secondary_color !~ '^#[0-9a-fA-F]{6}$' then
    raise exception 'Cor inválida (use o formato #RRGGBB)';
  end if;
  if jsonb_typeof(new.site_content) <> 'object'
     or (new.site_draft is not null and jsonb_typeof(new.site_draft) <> 'object') then
    raise exception 'Conteúdo do site inválido';
  end if;
  if pg_column_size(new.site_content) > 262144
     or (new.site_draft is not null and pg_column_size(new.site_draft) > 262144) then
    raise exception 'Conteúdo do site muito grande';
  end if;
  if new.site_draft is not null and (
       (new.site_draft->>'primary_color') !~ '^#[0-9a-fA-F]{6}$'
       or (new.site_draft->>'secondary_color') !~ '^#[0-9a-fA-F]{6}$') then
    raise exception 'Cor inválida (use o formato #RRGGBB)';
  end if;
  for p in
    select public.site_image_paths(new.site_content)
    union all select public.site_image_paths(coalesce(new.site_draft, '{}'::jsonb))
    union all select new.logo_url where new.logo_url is not null
  loop
    if split_part(p, '/', 1) <> new.barbershop_id::text then
      raise exception 'Imagem fora da pasta desta barbearia';
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists barbershop_settings_validate_site on public.barbershop_settings;
create trigger barbershop_settings_validate_site before insert or update on public.barbershop_settings
  for each row execute function public.validate_site_settings();

-- Owner publishes the draft: contact fields -> barbershops, colors/logo -> settings, rest -> site_content
create or replace function public.publish_site(_shop uuid) returns timestamptz
language plpgsql security definer set search_path=public as $$
declare d jsonb; ts timestamptz := now();
begin
  if not public.has_shop_role(auth.uid(), _shop, 'owner') then
    raise exception 'Apenas o proprietário pode publicar o site';
  end if;
  select site_draft into d from public.barbershop_settings where barbershop_id = _shop for update;
  if d is null then raise exception 'Não há alterações para publicar'; end if;
  if char_length(coalesce(trim(d->>'name'), '')) not between 2 and 120 then
    raise exception 'Informe o nome da barbearia';
  end if;

  update public.barbershops set
    name = trim(d->>'name'),
    address = nullif(trim(coalesce(d->>'address', '')), ''),
    phone = nullif(coalesce(d->>'phone', ''), ''),
    whatsapp = nullif(coalesce(d->>'whatsapp', ''), ''),
    email = nullif(lower(trim(coalesce(d->>'email', ''))), '')
  where id = _shop;

  update public.barbershop_settings set
    primary_color = d->>'primary_color',
    secondary_color = d->>'secondary_color',
    logo_url = nullif(coalesce(d->>'logo_url', ''), ''),
    site_content = d - array['name','address','phone','whatsapp','email','primary_color','secondary_color','logo_url'],
    site_draft = null,
    site_published_at = ts,
    updated_at = ts
  where barbershop_id = _shop;
  return ts;
end $$;
revoke execute on function public.publish_site(uuid) from public, anon;
grant execute on function public.publish_site(uuid) to authenticated;

-- Public site payload: active shops only, safe columns, published content only (never the draft)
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
              from public.services sv where sv.barbershop_id = b.id and sv.active), '[]'::jsonb)
  )
  from public.barbershops b
  left join public.barbershop_settings s on s.barbershop_id = b.id
  where b.slug = _slug and b.status = 'active'
$$;
grant execute on function public.public_barbershop(text) to anon, authenticated;