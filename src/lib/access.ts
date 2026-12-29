import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type ShopRole = Database["public"]["Enums"]["shop_role"];

export interface ShopAccess {
  membershipId: string;
  role: ShopRole;
  /** Owner, or member granted the finance permission. UX only; RLS enforces it. */
  canManageFinance: boolean;
  barbershop: { id: string; name: string; slug: string; status: Database["public"]["Enums"]["shop_status"] };
}

export interface UserAccess {
  userId: string;
  email: string;
  fullName: string;
  isPlatformAdmin: boolean;
  platformHasAdmin: boolean;
  shops: ShopAccess[];
}

export const ROLE_LABEL: Record<ShopRole | "superadmin", string> = {
  superadmin: "Superadmin",
  owner: "Dono",
  barber: "Barbeiro",
};

export const accessQuery = () =>
  queryOptions({
    queryKey: ["access"],
    queryFn: async (): Promise<UserAccess> => {
      const { data: userData, error: userErr } = await supabase.auth.getUser();
      if (userErr || !userData.user) throw new Error("Sessão expirada");
      const user = userData.user;

      const [profile, admin, hasAdmin, memberships] = await Promise.all([
        supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
        supabase.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle(),
        supabase.rpc("platform_has_admin"),
        supabase
          .from("memberships")
          .select("id, role, can_manage_finance, barbershops(id, name, slug, status)")
          .eq("user_id", user.id)
          .eq("active", true),
      ]);
      for (const r of [profile, admin, hasAdmin, memberships]) if (r.error) throw r.error;

      return {
        userId: user.id,
        email: user.email ?? "",
        fullName: profile.data?.full_name ?? "",
        isPlatformAdmin: !!admin.data,
        platformHasAdmin: !!hasAdmin.data,
        shops: (memberships.data ?? [])
          .filter((m) => m.barbershops)
          .map((m) => ({ membershipId: m.id, role: m.role, canManageFinance: m.role === "owner" || m.can_manage_finance, barbershop: m.barbershops! })),
      };
    },
  });

/** Accepts only same-app paths. Browsers read "/\" as "//" and drop control characters, so both are refused. */
export function safeRedirect(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  // eslint-disable-next-line no-control-regex
  return /[\\\u0000-\u001f]/.test(value) ? "/dashboard" : value;
}
