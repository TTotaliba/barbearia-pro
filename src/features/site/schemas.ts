import { z } from "zod";
import { digitsOnly, optionalPhone } from "@/features/barbershops/schemas";

export const HEX_RE = /^#[0-9a-fA-F]{6}$/;
export const LIMITS = { highlights: 6, team: 12, gallery: 16 } as const;

const text = (max: number) => z.string().trim().max(max, `Máximo de ${max} caracteres`);
const path = z.string().max(300).nullable();

/** Empty or an https:// link (blocks javascript:/data: links on the public site). */
const socialUrl = z
  .string()
  .trim()
  .max(255, "Máximo de 255 caracteres")
  .refine((v) => v === "" || /^https:\/\/[^\s]+\.[^\s]+$/i.test(v), "Use um link completo começando com https://");

export const highlightSchema = z.object({ title: text(60).min(2, "Informe o título"), text: text(220) });
export const teamMemberSchema = z.object({
  id: z.string().min(1),
  name: text(80).min(2, "Informe o nome"),
  role: text(60),
  photo: path,
});
export const galleryItemSchema = z.object({ id: z.string().min(1), path: z.string().min(1).max(300), caption: text(120) });

export const socialSchema = z.object({
  instagram: socialUrl,
  facebook: socialUrl,
  tiktok: socialUrl,
  youtube: socialUrl,
});

/** Site-only content (published copy lives in barbershop_settings.site_content). */
export const siteContentSchema = z.object({
  tagline: text(140),
  hero_image: path,
  about_title: text(80),
  about_text: text(1500),
  about_image: path,
  highlights: z.array(highlightSchema).max(LIMITS.highlights, `Máximo de ${LIMITS.highlights} diferenciais`),
  team: z.array(teamMemberSchema).max(LIMITS.team, `Máximo de ${LIMITS.team} barbeiros`),
  gallery: z.array(galleryItemSchema).max(LIMITS.gallery, `Máximo de ${LIMITS.gallery} fotos`),
  social: socialSchema,
});
export type SiteContent = z.infer<typeof siteContentSchema>;

/** Everything the owner edits: site content + identity/contact fields published to existing columns. */
export const siteDraftSchema = siteContentSchema.extend({
  name: text(120).min(2, "Informe o nome da barbearia"),
  address: text(300),
  phone: optionalPhone,
  whatsapp: optionalPhone,
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email("E-mail inválido").max(255)]),
  primary_color: z.string().regex(HEX_RE, "Use o formato #RRGGBB"),
  secondary_color: z.string().regex(HEX_RE, "Use o formato #RRGGBB"),
  logo_url: path,
});
export type SiteDraft = z.infer<typeof siteDraftSchema>;
export type SiteDraftInput = z.input<typeof siteDraftSchema>;

export const EMPTY_CONTENT: SiteContent = {
  tagline: "",
  hero_image: null,
  about_title: "",
  about_text: "",
  about_image: null,
  highlights: [],
  team: [],
  gallery: [],
  social: { instagram: "", facebook: "", tiktok: "", youtube: "" },
};

const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.slice(0, max) : "");
const strOrNull = (v: unknown) => (typeof v === "string" && v ? v : null);
const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]).filter((x) => x && typeof x === "object") : []);

/** Tolerant reader: stored JSON never crashes the site, unknown/missing fields fall back to empty. */
export function parseSiteContent(raw: unknown): SiteContent {
  const c = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const social = c["social"] && typeof c["social"] === "object" ? (c["social"] as Record<string, unknown>) : {};
  return {
    tagline: str(c["tagline"], 140),
    hero_image: strOrNull(c["hero_image"]),
    about_title: str(c["about_title"], 80),
    about_text: str(c["about_text"], 1500),
    about_image: strOrNull(c["about_image"]),
    highlights: arr(c["highlights"])
      .map((h) => ({ title: str(h["title"], 60), text: str(h["text"], 220) }))
      .filter((h) => h.title)
      .slice(0, LIMITS.highlights),
    team: arr(c["team"])
      .map((t, i) => ({ id: str(t["id"]) || `m${i}`, name: str(t["name"], 80), role: str(t["role"], 60), photo: strOrNull(t["photo"]) }))
      .filter((t) => t.name)
      .slice(0, LIMITS.team),
    gallery: arr(c["gallery"])
      .map((g, i) => ({ id: str(g["id"]) || `g${i}`, path: str(g["path"], 300), caption: str(g["caption"], 120) }))
      .filter((g) => g.path)
      .slice(0, LIMITS.gallery),
    social: {
      instagram: str(social["instagram"], 255),
      facebook: str(social["facebook"], 255),
      tiktok: str(social["tiktok"], 255),
      youtube: str(social["youtube"], 255),
    },
  };
}

export interface ShopIdentity {
  name: string;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  primary_color: string;
  secondary_color: string;
  logo_url: string | null;
}

/** Editor starting point: pending draft if any, otherwise what is published today. */
export function draftFrom(identity: ShopIdentity, published: unknown, draft: unknown): SiteDraft {
  const base: SiteDraft = {
    ...parseSiteContent(published),
    name: identity.name,
    address: identity.address ?? "",
    phone: identity.phone ?? "",
    whatsapp: identity.whatsapp ?? "",
    email: identity.email ?? "",
    primary_color: identity.primary_color,
    secondary_color: identity.secondary_color,
    logo_url: identity.logo_url,
  };
  if (!draft || typeof draft !== "object") return base;
  const d = draft as Record<string, unknown>;
  const hex = (v: unknown, fb: string) => (typeof v === "string" && HEX_RE.test(v) ? v : fb);
  return {
    ...parseSiteContent(draft),
    name: str(d["name"], 120) || base.name,
    address: str(d["address"], 300),
    phone: digitsOnly(str(d["phone"], 20)),
    whatsapp: digitsOnly(str(d["whatsapp"], 20)),
    email: str(d["email"], 255),
    primary_color: hex(d["primary_color"], base.primary_color),
    secondary_color: hex(d["secondary_color"], base.secondary_color),
    logo_url: strOrNull(d["logo_url"]),
  };
}

/** Reais text ("45", "45,90", "R$ 1.200,00") -> integer cents, or null when invalid. */
export function parsePriceToCents(value: string): number | null {
  const cleaned = value.replace(/[^\d,.]/g, "").trim();
  if (!cleaned) return null;
  const normalized = cleaned.includes(",") ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned;
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 100);
}

export const serviceSchema = z.object({
  name: text(80).min(2, "Informe o nome do serviço"),
  description: text(240),
  price: z.string().refine((v) => parsePriceToCents(v) !== null, "Informe um valor válido (ex.: 45,00)"),
  // Optional and informational only: booking slots never depend on service duration.
  duration_min: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= 5 && Number(v) <= 480), "Entre 5 e 480 minutos, ou deixe em branco"),
  active: z.boolean(),
});
export type ServiceInput = z.input<typeof serviceSchema>;
