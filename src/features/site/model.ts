import { whatsappLink } from "@/features/barbershops/schemas";
import type { SiteContent, ShopIdentity } from "./schemas";

export interface SiteHours { weekday: number; opens_at: string | null; closes_at: string | null; closed: boolean }
export interface SiteService { name: string; description: string | null; price_cents: number; duration_min: number | null }

/** Render-ready data for the shared site template (same shape for public site and owner preview). */
export interface SiteData {
  name: string;
  slug: string;
  tagline: string;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  timezone: string;
  primaryColor: string;
  secondaryColor: string;
  logoUrl: string | null;
  heroUrl: string | null;
  aboutTitle: string;
  aboutText: string;
  aboutUrl: string | null;
  highlights: { title: string; text: string }[];
  team: { id: string; name: string; role: string; photoUrl: string | null }[];
  gallery: { id: string; url: string; caption: string }[];
  social: { network: "instagram" | "facebook" | "tiktok" | "youtube"; url: string }[];
  hours: SiteHours[];
  services: SiteService[];
  /** True when at least one professional takes online bookings (then "Agendar" opens the booking flow). */
  onlineBooking: boolean;
}

export const COLOR_PRESETS = [
  { name: "Ouro clássico", primary: "#c8a24a", secondary: "#1a1a1a" },
  { name: "Cobre", primary: "#c27a43", secondary: "#1c1512" },
  { name: "Madeira", primary: "#d2b48c", secondary: "#2a1d15" },
  { name: "Marfim", primary: "#e6d8b8", secondary: "#121212" },
  { name: "Verde inglês", primary: "#c8a24a", secondary: "#1d2a22" },
  { name: "Bordô", primary: "#d4a857", secondary: "#2b1418" },
];

export const DEFAULT_TAGLINE = "Tradição, estilo e precisão em cada corte.";

/** Every storage path a site document references (used for signing and cleanup). */
export function collectImagePaths(c: Pick<SiteContent, "hero_image" | "about_image" | "team" | "gallery">, logo?: string | null): string[] {
  const paths = [c.hero_image, c.about_image, logo, ...c.team.map((t) => t.photo), ...c.gallery.map((g) => g.path)];
  return [...new Set(paths.filter((p): p is string => !!p))];
}

/** Only https links reach the public page. */
export function safeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Picks dark or light text for a hex background (WCAG relative luminance). */
export function readableForeground(hex: string): "dark" | "light" {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "light";
  const n = parseInt(m[1]!, 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
  // Contrast vs white (1.05/(L+0.05)) compared with contrast vs near-black.
  return (lum + 0.05) / 0.05 > 1.05 / (lum + 0.05) ? "dark" : "light";
}

export type BookingAction =
  | { kind: "online"; href: string }
  | { kind: "whatsapp"; href: string }
  | { kind: "phone"; href: string }
  | { kind: "contact"; href: "#contato" };

/**
 * Where "Agendar horário" leads: the online booking flow when the shop has a bookable
 * professional; otherwise a real channel of the shop (WhatsApp with a ready message, then phone).
 */
export function getBookingAction(shop: {
  name: string;
  whatsapp: string | null;
  phone: string | null;
  slug?: string;
  onlineBooking?: boolean;
}): BookingAction {
  if (shop.onlineBooking && shop.slug) return { kind: "online", href: `/${shop.slug}/agendar` };
  if (shop.whatsapp) {
    const msg = encodeURIComponent(`Olá! Gostaria de agendar um horário na ${shop.name}.`);
    return { kind: "whatsapp", href: `${whatsappLink(shop.whatsapp)}?text=${msg}` };
  }
  if (shop.phone) {
    const local = shop.phone.length > 11 ? shop.phone.slice(2) : shop.phone;
    return { kind: "phone", href: `tel:+55${local}` };
  }
  return { kind: "contact", href: "#contato" };
}

export function buildSiteData(
  raw: ShopIdentity & { slug: string; timezone: string | null; hours: SiteHours[]; services: SiteService[]; online_booking?: boolean },
  content: SiteContent,
  urls: Record<string, string>,
): SiteData {
  const url = (p: string | null) => (p ? urls[p] ?? null : null);
  const social = (["instagram", "facebook", "tiktok", "youtube"] as const)
    .map((network) => ({ network, url: safeExternalUrl(content.social[network]) }))
    .filter((s): s is { network: typeof s.network; url: string } => !!s.url);
  return {
    name: raw.name,
    slug: raw.slug,
    tagline: content.tagline || DEFAULT_TAGLINE,
    address: raw.address || null,
    phone: raw.phone || null,
    whatsapp: raw.whatsapp || null,
    email: raw.email || null,
    timezone: raw.timezone || "America/Sao_Paulo",
    primaryColor: raw.primary_color,
    secondaryColor: raw.secondary_color,
    logoUrl: url(raw.logo_url),
    heroUrl: url(content.hero_image),
    aboutTitle: content.about_title || `Conheça a ${raw.name}`,
    aboutText: content.about_text,
    aboutUrl: url(content.about_image),
    highlights: content.highlights,
    team: content.team.map((t) => ({ id: t.id, name: t.name, role: t.role, photoUrl: url(t.photo) })),
    gallery: content.gallery.flatMap((g) => {
      const u = url(g.path);
      return u ? [{ id: g.id, url: u, caption: g.caption }] : [];
    }),
    social,
    hours: raw.hours,
    services: raw.services,
    onlineBooking: !!raw.online_booking,
  };
}

/** "Aberto agora · até 19:00" style status in the shop's timezone. */
export function openStatus(hours: SiteHours[], timezone: string, now = new Date()): { open: boolean; label: string } | null {
  if (!hours.length) return null;
  let weekday: number;
  let minutes: number;
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
    minutes = Number(get("hour")) * 60 + Number(get("minute"));
  } catch {
    return null;
  }
  const toMin = (t: string | null) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);
  const today = hours.find((h) => h.weekday === weekday);
  if (today && !today.closed) {
    const o = toMin(today.opens_at);
    const c = toMin(today.closes_at);
    if (o !== null && c !== null && minutes >= o && minutes < c) return { open: true, label: `Aberto agora · até ${today.closes_at!.slice(0, 5)}` };
    if (o !== null && minutes < o) return { open: false, label: `Fechado · abre hoje às ${today.opens_at!.slice(0, 5)}` };
  }
  return { open: false, label: "Fechado agora" };
}

export const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const brl = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
