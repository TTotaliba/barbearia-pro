import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createBarbershopSchema } from "./schemas";
import { passwordSetupRedirect } from "./redirects";

const originSchema = z
  .string()
  .url()
  .refine((v) => /^https?:\/\//.test(v), "Origem inválida")
  .transform((v) => new URL(v).origin);

async function assertPlatformAdmin(supabase: SupabaseClient<Database>, userId: string) {
  const { data, error } = await supabase.rpc("is_platform_admin", { _uid: userId });
  if (error || !data) throw new Error("Acesso restrito ao Superadmin.");
}

/**
 * Creates a barbershop, its default settings/hours and associates its owner.
 * New owners receive an e-mail invite to set their own password; existing
 * accounts are simply associated. Service-role access is used only for the
 * auth invite, after the caller is verified as Superadmin.
 */
export const createBarbershop = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z.object({ shop: createBarbershopSchema, origin: originSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertPlatformAdmin(supabase, userId);
    const { shop, origin } = data;

    const { data: taken, error: slugErr } = await supabase
      .from("barbershops")
      .select("id")
      .eq("slug", shop.slug)
      .maybeSingle();
    if (slugErr) throw new Error("Não foi possível validar o identificador.");
    if (taken) throw new Error("Este identificador (slug) já está em uso.");

    const { data: existingId, error: findErr } = await supabase.rpc("admin_find_user", {
      _email: shop.ownerEmail,
    });
    if (findErr) throw new Error("Não foi possível verificar o e-mail do proprietário.");

    let ownerId = existingId as string | null;
    let invited = false;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    if (!ownerId) {
      const { data: inv, error: invErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(shop.ownerEmail, {
        data: { full_name: shop.ownerName },
        redirectTo: `${origin}/definir-senha`,
      });
      if (invErr || !inv.user) {
        console.error("[createBarbershop] invite failed", invErr);
        throw new Error(`Não foi possível enviar o convite: ${invErr?.message ?? "erro desconhecido"}`);
      }
      ownerId = inv.user.id;
      invited = true;
    }

    const { data: shopId, error: createErr } = await supabase.rpc("admin_create_barbershop", {
      _name: shop.name,
      _slug: shop.slug,
      _status: shop.status,
      _address: shop.address,
      _phone: shop.phone,
      _whatsapp: shop.whatsapp,
      _email: shop.email,
      _owner_id: ownerId,
    });

    if (createErr || !shopId) {
      // Roll back the account created just for this barbershop.
      if (invited) await supabaseAdmin.auth.admin.deleteUser(ownerId);
      throw new Error(createErr?.message ?? "Não foi possível criar a barbearia.");
    }

    return { id: shopId as string, invited, ownerEmail: shop.ownerEmail };
  });

/** Re-sends the password-setup invite to an owner who never signed in. */
export const resendOwnerInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z.object({ barbershopId: z.string().uuid(), userId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertPlatformAdmin(supabase, userId);

    const { data: membership, error } = await supabase
      .from("memberships")
      .select("id")
      .eq("barbershop_id", data.barbershopId)
      .eq("user_id", data.userId)
      .eq("role", "owner")
      .maybeSingle();
    if (error || !membership) throw new Error("Proprietário não encontrado nesta barbearia.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: u, error: uErr } = await supabaseAdmin.auth.admin.getUserById(data.userId);
    if (uErr || !u.user?.email) throw new Error("Conta do proprietário não encontrada.");
    if (u.user.last_sign_in_at) throw new Error("O proprietário já ativou a conta.");

    const { error: invErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(u.user.email, {
      redirectTo: passwordSetupRedirect(getRequest().url),
    });
    if (invErr) throw new Error(`Não foi possível reenviar o convite: ${invErr.message}`);
    return { email: u.user.email };
  });
