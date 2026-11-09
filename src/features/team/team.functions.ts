import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const originSchema = z
  .string()
  .url()
  .refine((v) => /^https?:\/\//.test(v), "Origem inválida")
  .transform((v) => new URL(v).origin);

async function assertOwner(supabase: SupabaseClient<Database>, userId: string, shopId: string) {
  const { data, error } = await supabase.rpc("has_shop_role", { _uid: userId, _shop: shopId, _role: "owner" });
  if (error || !data) throw new Error("Apenas o dono da barbearia pode gerenciar a equipe.");
}

/**
 * Adds a barber to the owner's shop. New people get an e-mail invite to set their password;
 * existing accounts are associated directly. The service role is used only for the Auth
 * lookup/invite, after the caller is verified as owner; the membership is written with the
 * owner's own (RLS-checked) session.
 */
export const inviteBarber = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        shopId: z.string().uuid(),
        name: z.string().trim().min(2, "Informe o nome").max(100),
        email: z.string().trim().toLowerCase().email("E-mail inválido").max(255),
        origin: originSchema,
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwner(supabase, userId, data.shopId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: found, error: findErr } = await supabaseAdmin.rpc("service_find_user", { _email: data.email });
    if (findErr) throw new Error("Não foi possível verificar o e-mail.");
    let barberId = (found as string | null) ?? null;
    let invited = false;

    if (barberId) {
      const { data: admin } = await supabaseAdmin.from("platform_admins").select("user_id").eq("user_id", barberId).maybeSingle();
      if (admin) throw new Error("Este e-mail pertence a um administrador da plataforma.");
      const { data: existing } = await supabase
        .from("memberships")
        .select("id, role, active")
        .eq("barbershop_id", data.shopId)
        .eq("user_id", barberId)
        .maybeSingle();
      if (existing) {
        if (existing.role === "owner") throw new Error("Esta pessoa já é dona desta barbearia.");
        if (existing.active) throw new Error("Este barbeiro já faz parte da equipe.");
        const { error } = await supabase.from("memberships").update({ active: true }).eq("id", existing.id);
        if (error) throw new Error("Não foi possível reativar o barbeiro.");
        return { invited: false, reactivated: true, email: data.email };
      }
      const { data: profile } = await supabaseAdmin.from("profiles").select("full_name").eq("id", barberId).maybeSingle();
      if (profile && !profile.full_name.trim()) {
        await supabaseAdmin.from("profiles").update({ full_name: data.name }).eq("id", barberId);
      }
    } else {
      const { data: inv, error: invErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(data.email, {
        data: { full_name: data.name },
        redirectTo: `${data.origin}/definir-senha`,
      });
      if (invErr || !inv.user) {
        console.error("[inviteBarber] invite failed", invErr);
        throw new Error(`Não foi possível enviar o convite: ${invErr?.message ?? "erro desconhecido"}`);
      }
      barberId = inv.user.id;
      invited = true;
    }

    const { error: memErr } = await supabase
      .from("memberships")
      .insert({ user_id: barberId, barbershop_id: data.shopId, role: "barber" });
    if (memErr) {
      if (invited) await supabaseAdmin.auth.admin.deleteUser(barberId);
      console.error("[inviteBarber] membership", memErr);
      throw new Error("Não foi possível adicionar o barbeiro à equipe.");
    }
    return { invited, reactivated: false, email: data.email };
  });

/** Re-sends the password-setup invite to a barber who never signed in. */
export const resendBarberInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z.object({ shopId: z.string().uuid(), membershipId: z.string().uuid(), origin: originSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwner(supabase, userId, data.shopId);
    const { data: m, error } = await supabase
      .from("memberships")
      .select("user_id")
      .eq("id", data.membershipId)
      .eq("barbershop_id", data.shopId)
      .eq("role", "barber")
      .maybeSingle();
    if (error || !m) throw new Error("Barbeiro não encontrado nesta barbearia.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: u, error: uErr } = await supabaseAdmin.auth.admin.getUserById(m.user_id);
    if (uErr || !u.user?.email) throw new Error("Conta do barbeiro não encontrada.");
    if (u.user.last_sign_in_at) throw new Error("O barbeiro já ativou a conta.");
    const { error: invErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(u.user.email, { redirectTo: `${data.origin}/definir-senha` });
    if (invErr) throw new Error(`Não foi possível reenviar o convite: ${invErr.message}`);
    return { email: u.user.email };
  });
