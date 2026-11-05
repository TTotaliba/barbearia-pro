import { queryOptions, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { LOGO_MAX_BYTES, LOGO_TYPES, type ShopFields } from "./schemas";

type ShopRow = Database["public"]["Tables"]["barbershops"]["Row"];
type SettingsRow = Database["public"]["Tables"]["barbershop_settings"]["Row"];
type HoursRow = Database["public"]["Tables"]["business_hours"]["Row"];

export interface ShopOwner {
  membership_id: string;
  user_id: string;
  active: boolean;
  full_name: string | null;
  email: string | null;
  activated: boolean;
  invited_at: string | null;
  last_sign_in_at: string | null;
}

export interface ShopDetail {
  shop: ShopRow;
  settings: SettingsRow | null;
  owners: ShopOwner[];
  counts: { barbers: number; services: number; clients: number };
  hours: HoursRow[];
}

export const adminShopsQuery = () =>
  queryOptions({
    queryKey: ["admin", "barbershops"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_list_barbershops");
      if (error) throw error;
      return data ?? [];
    },
  });

export const adminShopQuery = (id: string) =>
  queryOptions({
    queryKey: ["admin", "barbershops", id],
    queryFn: async (): Promise<ShopDetail | null> => {
      const { data, error } = await supabase.rpc("admin_get_barbershop", { _id: id });
      if (error) throw error;
      return (data as unknown as ShopDetail | null) ?? null;
    },
  });

export async function updateShop(id: string, fields: ShopFields) {
  const { error } = await supabase
    .from("barbershops")
    .update({
      name: fields.name,
      slug: fields.slug,
      status: fields.status,
      address: fields.address || null,
      phone: fields.phone || null,
      whatsapp: fields.whatsapp || null,
      email: fields.email || null,
    })
    .eq("id", id);
  if (error) {
    if (error.code === "23505") throw new Error("Este identificador (slug) já está em uso.");
    throw error;
  }
}

export async function setShopStatus(id: string, status: "active" | "suspended") {
  const { error } = await supabase.from("barbershops").update({ status }).eq("id", id);
  if (error) throw error;
}

export function validateLogo(file: File): string | null {
  if (!LOGO_TYPES.includes(file.type)) return "Envie uma imagem PNG, JPG ou WEBP.";
  if (file.size > LOGO_MAX_BYTES) return "A imagem deve ter no máximo 2 MB.";
  return null;
}

/** Uploads a logo into the shop's own folder and stores its path in settings. */
export async function uploadShopLogo(shopId: string, file: File, previousPath?: string | null) {
  const invalid = validateLogo(file);
  if (invalid) throw new Error(invalid);
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${shopId}/logo-${Date.now()}.${ext}`;
  const { error: upErr } = await supabase.storage.from("barbershop-logos").upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (upErr) throw upErr;
  const { error } = await supabase.from("barbershop_settings").update({ logo_url: path }).eq("barbershop_id", shopId);
  if (error) throw error;
  if (previousPath) await supabase.storage.from("barbershop-logos").remove([previousPath]);
  return path;
}

export async function removeShopLogo(shopId: string, path: string) {
  const { error } = await supabase.from("barbershop_settings").update({ logo_url: null }).eq("barbershop_id", shopId);
  if (error) throw error;
  await supabase.storage.from("barbershop-logos").remove([path]);
}

export function useLogoUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ["logo-url", path],
    enabled: !!path,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("barbershop-logos").createSignedUrl(path!, 60 * 60);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}

export const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}
