import { z } from "zod";

export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** "Barbearia São João" -> "barbearia-sao-joao" */
export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/g, "");
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

/** Display a stored digits-only phone, e.g. 11987654321 -> (11) 98765-4321 */
export function formatPhone(digits: string | null | undefined): string {
  if (!digits) return "";
  let d = digits;
  let prefix = "";
  if (d.length > 11 && d.startsWith("55")) {
    prefix = "+55 ";
    d = d.slice(2);
  }
  if (d.length === 11) return `${prefix}(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `${prefix}(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return prefix + d;
}

/** wa.me link; assumes Brazil (55) when no country code was stored. */
export function whatsappLink(digits: string): string {
  const full = digits.length <= 11 ? `55${digits}` : digits;
  return `https://wa.me/${full}`;
}

export const optionalPhone = z
  .string()
  .trim()
  .transform(digitsOnly)
  .refine((v) => v === "" || (v.length >= 10 && v.length <= 13), "Informe DDD + número (10 a 13 dígitos)");

/** Slugs are top-level public URLs (/<slug>), so app paths are blocked (mirrored by a DB constraint). */
export const RESERVED_SLUGS = [
  "admin", "api", "app", "assets", "auth", "b", "barberpro", "cadastro", "convite", "dashboard",
  "definir-senha", "entrar", "favicon", "login", "painel", "perfil", "reset-password", "robots",
  "sitemap", "static", "www",
];

export const slugSchema = z
  .string()
  .trim()
  .min(3, "Mínimo de 3 caracteres")
  .max(50, "Máximo de 50 caracteres")
  .regex(SLUG_RE, "Use apenas letras minúsculas, números e hífens (ex.: barbearia-centro)")
  .refine((v) => !RESERVED_SLUGS.includes(v), "Este identificador é reservado pelo sistema. Escolha outro.");

export const shopStatusSchema = z.enum(["active", "suspended"]);

export const shopFieldsSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome").max(120, "Máximo de 120 caracteres"),
  slug: slugSchema,
  status: shopStatusSchema,
  address: z.string().trim().max(300, "Máximo de 300 caracteres"),
  phone: optionalPhone,
  whatsapp: optionalPhone,
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email("E-mail inválido").max(255)]),
});
export type ShopFields = z.infer<typeof shopFieldsSchema>;
export type ShopFieldsInput = z.input<typeof shopFieldsSchema>;

export const ownerSchema = z.object({
  ownerName: z.string().trim().min(2, "Informe o nome do proprietário").max(100),
  ownerEmail: z.string().trim().toLowerCase().email("E-mail inválido").max(255),
});

export const createBarbershopSchema = shopFieldsSchema.merge(ownerSchema);
export type CreateBarbershopInput = z.input<typeof createBarbershopSchema>;

export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

export const STATUS_LABEL: Record<"active" | "suspended", string> = {
  active: "Ativa",
  suspended: "Suspensa",
};
