-- Integration checks for the existing BarberPro test fixtures.
-- Every attempted write runs inside a transaction and is rolled back.
BEGIN;

-- Fixture guard: these are the existing Test Centro / Test Bairro accounts.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.memberships
    WHERE id = 'b244a31d-fb91-4566-9b01-66f63c9f3480'
      AND user_id = '2eae8485-eb8e-49b3-855e-b08f1f52626e'
      AND barbershop_id = '81753a48-c2c1-4b9a-896f-ad4207a6aafc'
      AND role = 'barber'
  ) THEN
    RAISE EXCEPTION 'Fixture de barbeiro da Teste Centro ausente; nenhum teste foi executado.';
  END IF;
END $$;

-- Simulate a finance delegate; the transaction rolls this back with every other write.
UPDATE public.memberships SET can_manage_finance = true
WHERE id = 'b244a31d-fb91-4566-9b01-66f63c9f3480';

-- Rule 1: an owner cannot promote a barber or access another tenant.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"e205176e-817f-4508-831f-2c29b15f3d0a","role":"authenticated"}', true);
DO $$
DECLARE changed integer;
BEGIN
  BEGIN
    UPDATE public.memberships SET role = 'owner'
    WHERE id = 'b244a31d-fb91-4566-9b01-66f63c9f3480';
    GET DIAGNOSTICS changed = ROW_COUNT;
    IF changed <> 0 THEN
      RAISE EXCEPTION 'Falha: dono conseguiu promover um barbeiro.';
    END IF;
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  IF (SELECT role FROM public.memberships WHERE id = 'b244a31d-fb91-4566-9b01-66f63c9f3480') <> 'barber' THEN
    RAISE EXCEPTION 'Falha: papel do barbeiro foi alterado.';
  END IF;

  UPDATE public.memberships SET active = active
  WHERE id = 'b244a31d-fb91-4566-9b01-66f63c9f3480';
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN
    RAISE EXCEPTION 'Falha: gestão legítima da equipe foi bloqueada.';
  END IF;

  UPDATE public.memberships SET active = false
  WHERE id = 'b244a31d-fb91-4566-9b01-66f63c9f3480';
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = '2eae8485-eb8e-49b3-855e-b08f1f52626e') THEN
    RAISE EXCEPTION 'Falha: perfil de membro desativado continua visível.';
  END IF;
  UPDATE public.memberships SET active = true
  WHERE id = 'b244a31d-fb91-4566-9b01-66f63c9f3480';

  IF EXISTS (SELECT 1 FROM public.memberships WHERE barbershop_id = '1e027a99-70ae-4381-8d85-7154752b502e')
     OR EXISTS (SELECT 1 FROM public.appointments WHERE barbershop_id = '1e027a99-70ae-4381-8d85-7154752b502e')
     OR EXISTS (SELECT 1 FROM public.financial_entries WHERE barbershop_id = '1e027a99-70ae-4381-8d85-7154752b502e') THEN
    RAISE EXCEPTION 'Falha: dono acessou outra barbearia.';
  END IF;

  INSERT INTO public.commission_rules(barbershop_id, membership_id, service_id, kind, value)
  VALUES ('81753a48-c2c1-4b9a-896f-ad4207a6aafc', 'b244a31d-fb91-4566-9b01-66f63c9f3480', 'b1b62fc1-4db0-41fb-bb91-39cfba69c297', 'percent', 10);
END $$;

-- Rule 2: a barber sees only their own profile, membership and professional agenda.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"2eae8485-eb8e-49b3-855e-b08f1f52626e","role":"authenticated"}', true);
DO $$
DECLARE changed integer;
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id <> auth.uid()) THEN
    RAISE EXCEPTION 'Falha: barbeiro leu perfil de outro membro.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.memberships WHERE user_id <> auth.uid()) THEN
    RAISE EXCEPTION 'Falha: barbeiro leu vínculo de outro membro.';
  END IF;
  IF (SELECT count(*) FROM public.shop_professionals('81753a48-c2c1-4b9a-896f-ad4207a6aafc')) <> 1 THEN
    RAISE EXCEPTION 'Falha: agenda profissional do barbeiro não está limitada ao próprio registro.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.barbershop_settings WHERE barbershop_id = '81753a48-c2c1-4b9a-896f-ad4207a6aafc') THEN
    RAISE EXCEPTION 'Falha: barbeiro leu rascunho ou configurações reservadas do site.';
  END IF;
  IF public.shop_timezone('81753a48-c2c1-4b9a-896f-ad4207a6aafc') IS NULL THEN
    RAISE EXCEPTION 'Falha: fuso necessário para a agenda foi bloqueado.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.clients WHERE barbershop_id = '1e027a99-70ae-4381-8d85-7154752b502e')
     OR EXISTS (SELECT 1 FROM public.financial_entries WHERE barbershop_id = '1e027a99-70ae-4381-8d85-7154752b502e') THEN
    RAISE EXCEPTION 'Falha: barbeiro acessou outra barbearia.';
  END IF;

  UPDATE public.memberships SET can_manage_finance = true WHERE user_id = auth.uid();
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 0 THEN
    RAISE EXCEPTION 'Falha: barbeiro alterou a própria permissão financeira.';
  END IF;

  BEGIN
    INSERT INTO public.commission_rules(barbershop_id, kind, value)
    VALUES ('81753a48-c2c1-4b9a-896f-ad4207a6aafc', 'percent', 90);
    RAISE EXCEPTION 'Falha: responsável financeiro criou regra de comissão.';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    PERFORM public.pay_commissions('81753a48-c2c1-4b9a-896f-ad4207a6aafc', ARRAY[]::uuid[], 'pix', current_date);
    RAISE EXCEPTION 'Falha: responsável financeiro executou repasse.';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE 'Apenas o dono%' THEN RAISE; END IF;
  END;

  BEGIN
    PERFORM public.staff_register_payment('fedb71df-54c2-453f-be03-0530b9a0aba0', 'pix', 9999.99, current_date);
    RAISE EXCEPTION 'Falha: responsável financeiro inflou o pagamento.';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE 'Apenas o dono pode registrar um valor diferente%' THEN RAISE; END IF;
  END;
END $$;

-- Rule 3: an inflated paid entry cannot increase a percentage commission above the service price.
RESET ROLE;
DO $$
DECLARE v_appointment uuid; v_commission public.commissions;
BEGIN
  INSERT INTO public.commission_rules(barbershop_id, kind, value)
  VALUES ('81753a48-c2c1-4b9a-896f-ad4207a6aafc', 'percent', 10);
  INSERT INTO public.appointments(barbershop_id, client_id, barber_id, service_id, starts_at, ends_at, status, source)
  VALUES ('81753a48-c2c1-4b9a-896f-ad4207a6aafc', 'fe2c8208-df27-4939-b1f0-07230824060d',
    'b244a31d-fb91-4566-9b01-66f63c9f3480', 'b1b62fc1-4db0-41fb-bb91-39cfba69c297',
    now() + interval '120 days', now() + interval '120 days 30 minutes', 'completed', 'staff')
  RETURNING id INTO v_appointment;
  INSERT INTO public.financial_entries(barbershop_id, type, description, amount, entry_date, payment_method, status, appointment_id)
  VALUES ('81753a48-c2c1-4b9a-896f-ad4207a6aafc', 'income', 'Teste de segurança', 9999.99, current_date, 'pix', 'paid', v_appointment);
  SELECT * INTO v_commission FROM public.commissions WHERE appointment_id = v_appointment;
  IF v_commission.base_amount <> 40.00 OR v_commission.amount <> 4.00 THEN
    RAISE EXCEPTION 'Falha: comissão excedeu a base permitida. Base %, valor %', v_commission.base_amount, v_commission.amount;
  END IF;
END $$;

-- Rule 4: public booking remains available without exposing tables or internal helpers.
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{}', true);
DO $$
BEGIN
  IF has_table_privilege('anon', 'public.appointments', 'SELECT')
     OR has_table_privilege('anon', 'public.appointments', 'INSERT')
     OR has_table_privilege('anon', 'public.appointments', 'UPDATE')
     OR has_table_privilege('anon', 'public.appointments', 'DELETE') THEN
    RAISE EXCEPTION 'Falha: visitante possui acesso direto a agendamentos.';
  END IF;
  IF has_function_privilege('anon', 'public.is_platform_admin(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Falha: visitante executa função interna de permissão.';
  END IF;
  IF public.public_barbershop('barbearia-teste-centro') IS NULL
     OR public.public_booking_options('barbearia-teste-centro') IS NULL THEN
    RAISE EXCEPTION 'Falha: site ou agendamento público foi bloqueado.';
  END IF;
  IF has_table_privilege('authenticated', 'public.financial_entries', 'TRUNCATE') THEN
    RAISE EXCEPTION 'Falha: usuário autenticado pode esvaziar o financeiro.';
  END IF;
  IF has_function_privilege('authenticated', 'public.claim_platform_admin()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Falha: usuário ainda pode reivindicar o primeiro Superadmin.';
  END IF;
END $$;

-- Rule 5: public bookings never attach to an existing client or disclose a phone-based booking count.
RESET ROLE;
SELECT set_config('test.original_client', id::text, true)
FROM public.clients
WHERE barbershop_id = '81753a48-c2c1-4b9a-896f-ad4207a6aafc' AND phone = '11990000001'
ORDER BY created_at LIMIT 1;
SELECT set_config('test.original_appointments', count(*)::text, true)
FROM public.appointments WHERE client_id = current_setting('test.original_client')::uuid;

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{}', true);
DO $$
DECLARE
  v_service uuid;
  v_slot timestamptz;
  v_result jsonb;
BEGIN
  SELECT (service->>'id')::uuid INTO v_service
  FROM jsonb_array_elements(public.public_booking_options('barbearia-teste-centro')->'services') AS service
  LIMIT 1;

  SELECT slot_start INTO v_slot
  FROM public.public_available_slots('barbearia-teste-centro', NULL, current_date, current_date + 45)
  WHERE slot_start > now() ORDER BY slot_start LIMIT 1;
  IF v_service IS NULL OR v_slot IS NULL THEN RAISE EXCEPTION 'Fixture de agendamento público indisponível.'; END IF;

  v_result := public.public_book_appointment(
    'barbearia-teste-centro', v_service, NULL, v_slot, 'Teste SQL Seguranca Identidade', '11990000001'
  );
  PERFORM set_config('test.identity_token', v_result->>'token', true);

  FOR i IN 1..4 LOOP
    SELECT slot_start INTO v_slot
    FROM public.public_available_slots('barbearia-teste-centro', NULL, current_date, current_date + 45)
    WHERE slot_start > now() ORDER BY slot_start LIMIT 1;
    v_result := public.public_book_appointment(
      'barbearia-teste-centro', v_service, NULL, v_slot, 'Teste SQL Seguranca Repeticao', '11987654321'
    );
  END LOOP;
END $$;

RESET ROLE;
DO $$
DECLARE v_new_client uuid;
BEGIN
  SELECT client_id INTO v_new_client FROM public.appointments
  WHERE public_token = current_setting('test.identity_token')::uuid;
  IF v_new_client IS NULL OR v_new_client = current_setting('test.original_client')::uuid THEN
    RAISE EXCEPTION 'Falha: reserva pública foi associada ao cliente existente.';
  END IF;
  IF (SELECT count(*) FROM public.appointments WHERE client_id = current_setting('test.original_client')::uuid)
     <> current_setting('test.original_appointments')::integer THEN
    RAISE EXCEPTION 'Falha: histórico do cliente existente foi alterado.';
  END IF;
  IF (SELECT count(*) FROM public.clients WHERE name = 'Teste SQL Seguranca Repeticao' AND phone = '11987654321') <> 4 THEN
    RAISE EXCEPTION 'Falha: telefone não verificado continua sendo usado como identidade ou limite.';
  END IF;
END $$;

-- Rule 6: a barber cannot change the price of their own appointment (it drives commissions and payments).
RESET ROLE;
DO $$
DECLARE v_appointment uuid;
BEGIN
  INSERT INTO public.appointments(barbershop_id, client_id, barber_id, service_id, starts_at, ends_at, status, source)
  VALUES ('81753a48-c2c1-4b9a-896f-ad4207a6aafc', 'fe2c8208-df27-4939-b1f0-07230824060d',
    'b244a31d-fb91-4566-9b01-66f63c9f3480', 'b1b62fc1-4db0-41fb-bb91-39cfba69c297',
    now() + interval '130 days', now() + interval '130 days 30 minutes', 'scheduled', 'staff')
  RETURNING id INTO v_appointment;
  PERFORM set_config('test.price_appointment', v_appointment::text, true);
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"2eae8485-eb8e-49b3-855e-b08f1f52626e","role":"authenticated"}', true);
DO $$
DECLARE changed integer; v_price integer;
BEGIN
  BEGIN
    UPDATE public.appointments SET price_cents = 1
    WHERE id = current_setting('test.price_appointment')::uuid;
    GET DIAGNOSTICS changed = ROW_COUNT;
  EXCEPTION WHEN others THEN
    changed := 0;
  END;
  RESET ROLE;
  SELECT price_cents INTO v_price FROM public.appointments
  WHERE id = current_setting('test.price_appointment')::uuid;
  IF changed <> 0 OR v_price = 1 THEN
    RAISE EXCEPTION 'Falha: barbeiro alterou o preço do próprio atendimento.';
  END IF;
END $$;

RESET ROLE;
SELECT 'Todos os testes de isolamento passaram; nenhuma alteração foi mantida.' AS security_test_result;
ROLLBACK;
