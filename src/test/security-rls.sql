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

  IF EXISTS (SELECT 1 FROM public.memberships WHERE barbershop_id = '1e027a99-70ae-4381-8d85-7154752b502e')
     OR EXISTS (SELECT 1 FROM public.appointments WHERE barbershop_id = '1e027a99-70ae-4381-8d85-7154752b502e')
     OR EXISTS (SELECT 1 FROM public.financial_entries WHERE barbershop_id = '1e027a99-70ae-4381-8d85-7154752b502e') THEN
    RAISE EXCEPTION 'Falha: dono acessou outra barbearia.';
  END IF;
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
  IF EXISTS (SELECT 1 FROM public.clients WHERE barbershop_id = '1e027a99-70ae-4381-8d85-7154752b502e')
     OR EXISTS (SELECT 1 FROM public.financial_entries WHERE barbershop_id = '1e027a99-70ae-4381-8d85-7154752b502e') THEN
    RAISE EXCEPTION 'Falha: barbeiro acessou outra barbearia.';
  END IF;

  UPDATE public.memberships SET can_manage_finance = true WHERE user_id = auth.uid();
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 0 THEN
    RAISE EXCEPTION 'Falha: barbeiro alterou a própria permissão financeira.';
  END IF;
END $$;

-- Rule 3: public booking remains available without exposing tables or internal helpers.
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
END $$;

RESET ROLE;
SELECT 'Todos os testes de isolamento passaram; nenhuma alteração foi mantida.' AS security_test_result;
ROLLBACK;
