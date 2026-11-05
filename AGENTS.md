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
- Shop logos live in the private `barbershop-logos` bucket under `<barbershop_id>/`; `barbershop_settings.logo_url` stores the object path and UIs use signed URLs — why: public buckets are blocked in this workspace.
- Public shop site (`/b/$slug`) reads only through the `public_barbershop` RPC (active shops, safe columns) — why: anon has no table grants.
