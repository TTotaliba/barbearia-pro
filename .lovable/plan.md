# BarberPro — Planejamento Técnico (Etapa 0: Fundação)

Plataforma SaaS multi-barbearia. Cada barbearia (tenant) tem dados, usuários, configurações e identidade visual próprios, totalmente isolados. Backend: Lovable Cloud (PostgreSQL + Auth + Storage + RLS). Frontend: React + TypeScript + Tailwind (TanStack Start).

## 1. Requisitos considerados (todas as etapas)
- Gestão de barbearias (planos, status ativa/suspensa) pelo Superadmin
- Equipe: dono convida barbeiros; barbeiro vê só a própria agenda/comissões
- Serviços (preço, duração), clientes, agendamentos, horários de funcionamento, folgas/bloqueios
- Financeiro: atendimentos concluídos, pagamentos, comissões por barbeiro
- Identidade visual por barbearia (logo, cores, nome, slug)
- Futuro: página pública de agendamento por slug (`/b/minha-barbearia`), relatórios, assinaturas

## 2. Níveis de acesso
| Papel | Escopo | Pode |
|---|---|---|
| Superadmin | Plataforma inteira | Criar/suspender barbearias, ver métricas globais, atribuir donos |
| Dono | Sua(s) barbearia(s) | Tudo dentro do tenant: equipe, serviços, agenda, financeiro, aparência |
| Barbeiro | Sua barbearia, dados próprios | Ver/gerenciar seus agendamentos, clientes atendidos, suas comissões |

- Superadmin fica em tabela global `platform_admins` (nunca no perfil).
- Dono/Barbeiro ficam em `memberships` (usuário x barbearia x papel), permitindo um usuário em mais de uma barbearia no futuro.

## 3. Modelo de dados

```text
auth.users 1─1 profiles
auth.users 1─N memberships N─1 barbershops
platform_admins (user_id)
barbershops 1─1 barbershop_settings (cores, logo, fuso, regras de agenda)
barbershops 1─N business_hours
barbershops 1─N services
barbershops 1─N clients
memberships(barbeiro) 1─N barber_services N─1 services
memberships(barbeiro) 1─N time_off
barbershops 1─N appointments ─ client, barber(membership), service
appointments 1─N payments
appointments 1─1 commissions
barbershops 1─N invitations
```

Principais tabelas (todas as tabelas de tenant têm `barbershop_id` NOT NULL + índice):
- `barbershops`: id, name, slug (único), status (`active|suspended`), plan, created_at
- `profiles`: id (=auth.users.id), full_name, phone, avatar_url
- `platform_admins`: user_id
- `memberships`: id, user_id, barbershop_id, role (`owner|barber`), commission_rate, active; único (user_id, barbershop_id)
- `invitations`: barbershop_id, email, role, token, expires_at, accepted_at
- `barbershop_settings`: barbershop_id, primary_color, secondary_color, logo_url, timezone, slot_minutes, cancel_policy
- `business_hours`: barbershop_id, weekday, opens_at, closes_at, closed
- `services`: barbershop_id, name, price_cents, duration_min, active
- `barber_services`: barbershop_id, membership_id, service_id
- `clients`: barbershop_id, name, phone, email, notes
- `time_off`: barbershop_id, membership_id, starts_at, ends_at, reason
- `appointments`: barbershop_id, client_id, barber_id, service_id, starts_at, ends_at, status (`scheduled|confirmed|completed|cancelled|no_show`), price_cents; constraint de exclusão (btree_gist) impedindo sobreposição por barbeiro
- `payments`: barbershop_id, appointment_id, amount_cents, method, paid_at
- `commissions`: barbershop_id, appointment_id, membership_id, amount_cents, rate (calculada por trigger ao concluir)

Valores monetários em centavos (integer). Datas em `timestamptz`.

## 4. Isolamento entre barbearias
- Toda linha de tenant carrega `barbershop_id`; RLS ativa em 100% das tabelas.
- Funções `SECURITY DEFINER` (sem recursão de RLS):
  - `is_platform_admin(uid)`
  - `is_member(uid, shop_id)` — membro ativo, barbearia ativa
  - `has_shop_role(uid, shop_id, role)`
  - `my_membership_id(shop_id)`
- Barbearia suspensa: funções retornam false → acesso bloqueado automaticamente.
- Triggers validam que FKs cruzadas (cliente, serviço, barbeiro) pertencem à mesma `barbershop_id` do agendamento.
- Frontend mantém a "barbearia ativa" no contexto, mas a segurança nunca depende disso.

## 5. Políticas RLS (padrão)
| Tabela | SELECT | INSERT/UPDATE/DELETE |
|---|---|---|
| barbershops | membro ou superadmin | superadmin (dono edita nome/aparência via settings) |
| memberships | membros da mesma barbearia | dono da barbearia / superadmin |
| settings, hours, services | membros | dono |
| clients | membros | dono e barbeiro (insert/update), dono (delete) |
| appointments | dono: todos; barbeiro: os seus | dono: todos; barbeiro: apenas os seus |
| payments | dono; barbeiro: dos seus atendimentos | dono |
| commissions | dono; barbeiro: as próprias | somente trigger/servidor |
| platform_admins | próprio usuário | ninguém via API |
| profiles | o próprio + colegas de barbearia | o próprio |

Grants explícitos para `authenticated`/`service_role` em cada tabela; `anon` só em visões públicas futuras (agendamento online).

## 6. Autenticação
- E-mail + senha (Google opcional depois). Confirmação de e-mail ativa.
- Trigger cria `profiles` no cadastro.
- Fluxos: login, cadastro via convite (token), recuperação de senha (`/reset-password`).
- Sem cadastro público de barbearias inicialmente: Superadmin cria a barbearia e convida o dono.
- Rotas protegidas por layouts: `_authenticated` → `_authenticated/admin/*` (superadmin) e `_authenticated/app/*` (dono/barbeiro, com seletor de barbearia).
- Ações sensíveis (convites, criar barbearia) em server functions com verificação de papel no servidor.

## 7. Arquitetura frontend
```text
src/
  routes/            páginas (login, admin/*, app/*)
  features/<domínio>/ api (queries/mutações), components, hooks, schemas (zod)
  components/ui      shadcn reutilizáveis
  components/layout  shells admin/app, sidebar
  lib/               auth, tenant context, formatação (moeda/data)
```
- TanStack Query para dados; zod para validação de formulários.
- Tema por barbearia: cores do `barbershop_settings` aplicadas como variáveis CSS no shell.
- Design system com tokens semânticos (sem cores fixas nos componentes).

## 8. Etapas de implementação
1. **Fundação**: ativar Lovable Cloud, migração completa do schema + funções + RLS + grants, design system, auth (login, reset, perfil), layouts protegidos, seed do primeiro Superadmin.
2. **Painel Superadmin**: CRUD de barbearias, suspensão, convite de dono.
3. **Configuração da barbearia**: aparência, horários, serviços, convite e gestão de barbeiros.
4. **Clientes e Agenda**: calendário por barbeiro, criação/edição de agendamentos, bloqueios, prevenção de conflito.
5. **Financeiro**: conclusão de atendimento, pagamentos, comissões, relatórios.
6. **Agendamento público** por slug e notificações (e-mail).
7. Dashboards, testes de RLS por papel e revisão de segurança.

Cada etapa entrega funcionalidade completa e real — sem dados simulados.

## Pontos a confirmar
- Um barbeiro pode trabalhar em mais de uma barbearia? (o modelo já suporta)
- Clientes terão login próprio no futuro ou só o agendamento público?
