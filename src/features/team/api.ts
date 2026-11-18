import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface TeamMember {
  id: string;
  user_id: string;
  role: "owner" | "barber";
  active: boolean;
  name: string;
  email: string | null;
  activated: boolean;
  invited_at: string | null;
  accepts_bookings: boolean;
  slot_minutes: number;
  is_me: boolean;
}

export const teamQuery = (shopId: string) =>
  queryOptions({
    queryKey: ["team", shopId],
    queryFn: async (): Promise<TeamMember[]> => {
      const { data, error } = await supabase.rpc("shop_team", { _shop: shopId });
      if (error) throw error;
      return (data as unknown as TeamMember[]) ?? [];
    },
  });

export async function setMemberActive(membershipId: string, active: boolean) {
  const { data, error } = await supabase.from("memberships").update({ active }).eq("id", membershipId).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Você não pode alterar este membro.");
}

/** membershipId -> can_manage_finance, for the owner's team page. */
export const financeAccessQuery = (shopId: string) =>
  queryOptions({
    queryKey: ["team-finance", shopId],
    queryFn: async (): Promise<Record<string, boolean>> => {
      const { data, error } = await supabase.from("memberships").select("id, can_manage_finance").eq("barbershop_id", shopId);
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((r) => [r.id, r.can_manage_finance]));
    },
  });

export async function setFinanceAccess(membershipId: string, value: boolean) {
  const { data, error } = await supabase.from("memberships").update({ can_manage_finance: value }).eq("id", membershipId).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Você não pode alterar este membro.");
}
