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

  -- An unverified phone number is not proof of identity. Never attach a public
  -- booking to an existing client or reveal whether that phone has appointments.
  insert into public.clients(barbershop_id, name, phone) values (v_shop, v_name, v_phone) returning id into v_client;

  insert into public.appointments(barbershop_id, client_id, barber_id, service_id, starts_at, ends_at, status, source, client_name)
  values (v_shop, v_client, v_barber, _service, _starts_at, v_end, 'scheduled', 'online', v_name)
  returning id into v_id;

  return public._appointment_public_json(v_id);
exception when exclusion_violation then
  raise exception 'Este horário não está mais disponível. Escolha outro horário.';
end $$;

comment on function public.public_book_appointment(text, uuid, uuid, timestamptz, text, text) is
  'Public bookings always create a separate client record; unverified phone numbers never select clients or disclose appointment counts.';