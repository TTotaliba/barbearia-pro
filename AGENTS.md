<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Architecture rules
- Multi-tenant: every tenant table carries `barbershop_id`; isolation is enforced only by RLS using SECURITY DEFINER helpers (`is_member`, `has_shop_role`, `is_platform_admin`, `my_membership_id`) — never rely on client-side filtering.
- Superadmin lives in `platform_admins`; owner/barber roles live in `memberships` (user × shop × role). Never store roles on profiles.
- Cross-tenant FK integrity is enforced by the `check_same_shop` trigger; commissions are written only by trigger.
- Money is integer cents; timestamps are timestamptz.
- Signed-in pages live under `src/routes/_authenticated/` (client-only gate); user access is loaded via `accessQuery` in `src/lib/access.ts`.
- Domain code goes in `src/features/<domain>/` (api, components, schemas) as new stages are added.
- Superadmin tenant management: DB reads/writes go through SECURITY DEFINER `admin_*` RPCs that check `is_platform_admin`; the service-role client is used only inside server functions for Auth invites/lookups, after verifying the caller — why: no admin keys in the browser and atomic creation of shop + settings + hours + owner membership.
- Only platform admins may change `barbershops.status`/`plan` (trigger-enforced) — why: owners must not reactivate or re-plan their own shop.
- All shop images (logo + site photos under `<barbershop_id>/site/`) live in the private `barbershop-logos` bucket; DB columns/JSON store object paths, UIs use signed URLs, and a trigger rejects paths outside the shop's own folder — why: public buckets are blocked in this workspace and tenants must never reference each other's files. Storage policies check ownership via the `can_manage_shop_folder` helper (inline subqueries mis-resolve `name`).
- Public shop site lives at `/$slug` (old `/b/$slug` redirects) and reads only through the `public_barbershop` RPC (active shops, safe columns, published content only) — why: anon has no table grants. App paths are reserved slugs (`RESERVED_SLUGS` + DB check `is_reserved_slug`); keep both lists in sync when adding a top-level route.
- One shared site template (`src/features/site/components/site-template.tsx`) renders every shop from a `SiteData` object built by `buildSiteData`; public site and owner preview use the same path — why: no per-shop sites.
- Site personalization is draft → publish: owners write `barbershop_settings.site_draft`; the owner-only `publish_site` RPC copies identity/contact to `barbershops`, colors/logo to settings and the rest to `site_content` — why: preview before going live while existing columns stay the source of truth. Services are edited live (also used by the agenda).
- "Agendar horário" goes through `BookingButton`/`getBookingAction` only; it opens `/$slug/agendar` when the shop has a bookable professional, else WhatsApp/phone — why: one swap point for every booking entry.
- Booking slots come only from each professional's `barber_settings.slot_minutes` + weekly `barber_availability` (or `barber_date_overrides` for a date) minus `time_off` and occupying appointments, computed in Postgres by `_free_slots` in the shop timezone — why: service duration must never drive slots, and one engine serves site and panels.
- Appointments are written only by SECURITY DEFINER RPCs (`public_book_appointment`, `public_request_cancellation`, `staff_set_appointment_status`, `staff_reschedule_appointment`); authenticated has no direct writes. A shop advisory lock plus `appointments_no_overlap` prevents races and client tampering. Public bookings create a new client row and never look up or count by phone — why: unverified phones must not change or expose client history.
- Status `scheduled` is displayed as "Pendente de confirmação"; only `cancelled`/`no_show` free a slot — why: enum values are not renamed.
- Public appointment pages use the unguessable `public_token`, never the short `code` — why: the code is shared over WhatsApp.
- Finance lives in `financial_entries` + per-shop `financial_categories` (legacy `payments` is deprecated). Amounts here are `numeric(12,2)` by explicit user request (exception to integer cents). Access via `can_manage_finance(shop)` = owner or member with `memberships.can_manage_finance`; platform admins read-only; nothing creates entries automatically — why: barbers must not see shop finances and payments are only recorded on staff confirmation. One non-cancelled entry per appointment (partial unique index). Owner UI: `/painel/$shopId/financeiro` and read-only `/admin/barbearias/$id/financeiro` share `FinancePanel`; KPIs are computed client-side from the period entries (paid → totals, pending apart, cancelled ignored).
- Commissions are payment-driven: `_sync_commission` (fired by triggers on `appointments` status and `financial_entries`) creates one commission when the appointment is completed AND has a paid income entry, snapshots price/base/rule (priority barber+service › service › barber › general from `commission_rules`) and cancels it when the payment is reversed (blocked if already paid out) — why: rule/price changes never touch history and nothing is double counted. Only owners write `commission_rules` or call `pay_commissions`; percentage commissions cap the paid base at the appointment price, and only owners register custom payment amounts — why: finance delegates must not inflate or pay their own commissions. Payout cancellation returns commissions to pending. Appointment payments go through `staff_register_payment`/`staff_reverse_payment` (finance permission). Dashboards/reports read server-computed `finance_report` (finance users + platform admins) and `my_finance_report` (caller's own membership only).
- Finance charts are presentation-only projections of existing period entries and reports; share chart components between overview and reports and scope visual tokens to `.finance-workspace` — why: reorganizing the UI must not change authoritative totals, permissions, financial records or other modules.
