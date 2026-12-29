import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";
import { buildSiteData, collectImagePaths, type SiteData } from "./model";
import { draftFrom, parseSiteContent, type ShopIdentity, type SiteDraft } from "./schemas";
import { compressImage, validateSiteImage } from "./image";

const BUCKET = "barbershop-logos";
export type ServiceRow = Database["public"]["Tables"]["services"]["Row"];
type HoursRow = Database["public"]["Tables"]["business_hours"]["Row"];

export interface SiteEditorData {
  shopId: string;
  slug: string;
  status: Database["public"]["Enums"]["shop_status"];
  timezone: string;
  identity: ShopIdentity;
  publishedRaw: unknown;
  draftRaw: unknown;
  hasDraft: boolean;
  publishedAt: string | null;
  services: ServiceRow[];
  hours: HoursRow[];
}

export const siteEditorQuery = (shopId: string) =>
  queryOptions({ queryKey: ["site-editor", shopId], queryFn: () => fetchSiteEditor(shopId) });

async function fetchSiteEditor(shopId: string): Promise<SiteEditorData> {
      const [shop, settings, services, hours] = await Promise.all([
        supabase.from("barbershops").select("id, name, slug, status, address, phone, whatsapp, email").eq("id", shopId).single(),
        supabase.from("barbershop_settings").select("*").eq("barbershop_id", shopId).single(),
        supabase.from("services").select("*").eq("barbershop_id", shopId).order("created_at").order("name"),
        supabase.from("business_hours").select("*").eq("barbershop_id", shopId).order("weekday"),
      ]);
      if (shop.error) throw shop.error;
      if (settings.error) throw settings.error;
      if (services.error) throw services.error;
      if (hours.error) throw hours.error;
      return {
        shopId,
        slug: shop.data.slug,
        status: shop.data.status,
        timezone: settings.data.timezone,
        identity: {
          name: shop.data.name,
          address: shop.data.address,
          phone: shop.data.phone,
          whatsapp: shop.data.whatsapp,
          email: shop.data.email,
          primary_color: settings.data.primary_color,
          secondary_color: settings.data.secondary_color,
          logo_url: settings.data.logo_url,
        },
        publishedRaw: settings.data.site_content,
        draftRaw: settings.data.site_draft,
        hasDraft: settings.data.site_draft !== null,
        publishedAt: settings.data.site_published_at,
        services: services.data,
        hours: hours.data,
      };
}

/** Fresh copy of what the site chat works on (draft if any, otherwise the published site). */
export async function loadSiteChat(shopId: string) {
  const e = await fetchSiteEditor(shopId);
  return { draft: draftFrom(e.identity, e.publishedRaw, e.draftRaw), hasDraft: e.hasDraft, services: e.services };
}

async function signPaths(paths: string[]): Promise<Record<string, string>> {
  const urls: Record<string, string> = {};
  if (!paths.length) return urls;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 60 * 60);
  if (error) throw error;
  for (const s of data ?? []) if (s.path && s.signedUrl) urls[s.path] = s.signedUrl;
  return urls;
}

/** Owner preview: the draft (or published content when there is no draft) rendered with the real template. */
export const sitePreviewQuery = (shopId: string) =>
  queryOptions({
    queryKey: ["site-preview", shopId],
    staleTime: 0,
    queryFn: async (): Promise<{ site: SiteData; hasDraft: boolean }> => {
      const e = await fetchSiteEditor(shopId);
      const d = draftFrom(e.identity, e.publishedRaw, e.draftRaw);
      const [urls, online] = await Promise.all([
        signPaths(collectImagePaths(d, d.logo_url)),
        supabase.rpc("shop_has_online_booking", { _shop: shopId }),
      ]);
      const site = buildSiteData(
        {
          ...d,
          address: d.address || null,
          phone: d.phone || null,
          whatsapp: d.whatsapp || null,
          email: d.email || null,
          slug: e.slug,
          timezone: e.timezone,
          hours: e.hours.map((h) => ({ weekday: h.weekday, opens_at: h.opens_at, closes_at: h.closes_at, closed: h.closed })),
          services: e.services.filter((s) => s.active),
          online_booking: !!online.data,
        },
        parseSiteContent(d),
        urls,
      );
      return { site, hasDraft: e.hasDraft };
    },
  });

export async function saveDraft(shopId: string, values: SiteDraft) {
  const { data, error } = await supabase
    .from("barbershop_settings")
    .update({ site_draft: values as unknown as Json })
    .eq("barbershop_id", shopId)
    .select("barbershop_id");
  if (error) throw error;
  if (!data?.length) throw new Error("Você não tem permissão para alterar o site desta barbearia.");
}

export async function discardDraft(shopId: string) {
  const { error } = await supabase.from("barbershop_settings").update({ site_draft: null }).eq("barbershop_id", shopId);
  if (error) throw error;
}

/** Publishes the saved draft, then removes site images no longer referenced. */
export async function publishSite(shopId: string) {
  const { error } = await supabase.rpc("publish_site", { _shop: shopId });
  if (error) throw error;
  await cleanupSiteFiles(shopId).catch((e) => console.warn("[publishSite] cleanup", e));
}

async function cleanupSiteFiles(shopId: string) {
  const { data: settings } = await supabase
    .from("barbershop_settings")
    .select("site_content, site_draft, logo_url")
    .eq("barbershop_id", shopId)
    .single();
  if (!settings) return;
  const keep = new Set([
    ...collectImagePaths(parseSiteContent(settings.site_content), settings.logo_url),
    ...collectImagePaths(parseSiteContent(settings.site_draft), (settings.site_draft as { logo_url?: string } | null)?.logo_url),
  ]);
  const { data: files } = await supabase.storage.from(BUCKET).list(`${shopId}/site`, { limit: 1000 });
  const remove = (files ?? []).map((f) => `${shopId}/site/${f.name}`).filter((p) => !keep.has(p));
  if (remove.length) await supabase.storage.from(BUCKET).remove(remove);
}

export async function uploadSiteImage(shopId: string, file: File, kind: string): Promise<string> {
  const invalid = validateSiteImage(file);
  if (invalid) throw new Error(invalid);
  // Logos keep transparency (PNG) and stay small; photos are resized and re-encoded.
  const keepOriginal = kind === "logo" && file.type === "image/png" && file.size <= 1.5 * 1024 * 1024;
  const blob = keepOriginal ? file : await compressImage(file, kind === "logo" ? 600 : 1920);
  const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
  const path = `${shopId}/site/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, upsert: false });
  if (error) throw error;
  return path;
}

export interface ServiceValues {
  name: string;
  description: string;
  price_cents: number;
  duration_min: number | null;
  active: boolean;
}

export async function createService(shopId: string, v: ServiceValues) {
  const { error } = await supabase.from("services").insert({ barbershop_id: shopId, ...v, description: v.description || null });
  if (error) throw error;
}

export async function updateService(id: string, v: Partial<ServiceValues>) {
  const patch = { ...v, ...(v.description !== undefined ? { description: v.description || null } : {}) };
  const { error } = await supabase.from("services").update(patch).eq("id", id);
  if (error) throw error;
}

export async function deleteService(id: string) {
  const { error } = await supabase.from("services").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") throw new Error("Este serviço já possui atendimentos registrados. Desative-o em vez de excluir.");
    throw error;
  }
}
