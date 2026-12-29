import { digitsOnly } from "@/features/barbershops/schemas";
import { brl } from "./model";
import { LIMITS, siteDraftSchema, type SiteDraft } from "./schemas";

/* Changes the site chat can make. Draft operations are applied here; service changes are live
   data (also used by the agenda), so they only run after the owner confirms them. */

export type ImageTarget = "logo" | "banner" | "about";
export type SocialField = "instagram" | "facebook" | "tiktok" | "youtube";
export type TextField =
  | "name"
  | "tagline"
  | "about_title"
  | "about_text"
  | "address"
  | "phone"
  | "whatsapp"
  | "email"
  | SocialField;

export type SiteOperation =
  | { op: "set_image"; target: ImageTarget; photo: string | null }
  | { op: "set_colors"; primary?: string; secondary?: string }
  | { op: "set_text"; field: TextField; value: string }
  | { op: "gallery_add"; photo: string; caption: string }
  | { op: "gallery_update"; id: string; photo?: string; caption?: string; position?: number }
  | { op: "gallery_remove"; id: string }
  | { op: "team_add"; name: string; role: string; photo: string | null }
  | {
      op: "team_update";
      id: string;
      name?: string;
      role?: string;
      photo?: string | null;
      position?: number;
    }
  | { op: "team_remove"; id: string }
  | { op: "highlights_set"; items: { title: string; text: string }[]; summary: string };

export interface ChatService {
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  duration_min: number | null;
  active: boolean;
}

export type ServiceAction = { summary: string } & (
  | {
      kind: "create";
      values: {
        name: string;
        description: string;
        price_cents: number;
        duration_min: number | null;
        active: boolean;
      };
    }
  | {
      kind: "update";
      id: string;
      values: { price_cents?: number; duration_min?: number; active?: boolean };
    }
  | { kind: "remove"; id: string }
);

export function updateServiceAction(
  service: ChatService,
  values: Extract<ServiceAction, { kind: "update" }>["values"],
): ServiceAction {
  const changes: string[] = [];
  if (values.price_cents !== undefined)
    changes.push(`${brl(service.price_cents)} → ${brl(values.price_cents)}`);
  if (values.duration_min !== undefined) changes.push(`${values.duration_min} min`);
  if (values.active !== undefined)
    changes.push(values.active ? "mostrar no site" : "esconder do site");
  return {
    kind: "update",
    id: service.id,
    values,
    summary: `${service.name}: ${changes.join(", ")}`,
  };
}

export const FIELD_LABEL: Record<TextField, string> = {
  name: "Nome da barbearia",
  tagline: "Slogan",
  about_title: "Título da seção Sobre",
  about_text: "Texto da seção Sobre",
  address: "Endereço",
  phone: "Telefone",
  whatsapp: "WhatsApp",
  email: "E-mail",
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  youtube: "YouTube",
};
const IMAGE_FIELD = {
  logo: ["logo_url", "Logo"],
  banner: ["hero_image", "Foto do banner"],
  about: ["about_image", "Foto da seção Sobre"],
} as const;

class Rejected extends Error {}

function indexOf(list: { id: string }[], id: string) {
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) throw new Rejected("Esse item não existe mais no site.");
  return i;
}

function moveTo<T>(list: T[], from: number, position: number) {
  const [item] = list.splice(from, 1);
  list.splice(Math.min(Math.max(position, 1), list.length + 1) - 1, 0, item!);
}

const issuesOf = (draft: SiteDraft) => {
  const parsed = siteDraftSchema.safeParse(draft);
  return parsed.success ? [] : parsed.error.issues;
};

/**
 * Applies operations one by one. An invalid one is refused with a reason and never blocks the
 * others; problems that already existed in the draft are not blamed on it.
 */
export function applyOperations(
  base: SiteDraft,
  operations: SiteOperation[],
  newId: () => string = () => crypto.randomUUID(),
): { draft: SiteDraft; applied: string[]; rejected: string[] } {
  let draft = base;
  const applied: string[] = [];
  const rejected: string[] = [];
  for (const operation of operations) {
    try {
      const next = structuredClone(draft);
      const done = applyOne(next, operation, newId);
      const known = new Set(issuesOf(draft).map((i) => i.path.join(".")));
      const problem = issuesOf(next).find((i) => !known.has(i.path.join(".")));
      if (problem) throw new Rejected(problem.message);
      draft = next;
      applied.push(done);
    } catch (error) {
      if (!(error instanceof Rejected)) throw error;
      if (!rejected.includes(error.message)) rejected.push(error.message);
    }
  }
  return { draft, applied, rejected };
}

function applyOne(d: SiteDraft, o: SiteOperation, newId: () => string): string {
  switch (o.op) {
    case "set_image": {
      const [field, label] = IMAGE_FIELD[o.target];
      d[field] = o.photo;
      return `${label}: ${o.photo ? "trocada" : "removida"}`;
    }
    case "set_colors": {
      const parts: string[] = [];
      if (o.primary) {
        d.primary_color = o.primary;
        parts.push(`destaque ${o.primary}`);
      }
      if (o.secondary) {
        d.secondary_color = o.secondary;
        parts.push(`fundo ${o.secondary}`);
      }
      return `Cores: ${parts.join(" e ")}`;
    }
    case "set_text": {
      let value = o.value.trim();
      if (o.field === "phone" || o.field === "whatsapp") value = digitsOnly(value);
      if (o.field === "email") value = value.toLowerCase();
      switch (o.field) {
        case "instagram":
        case "facebook":
        case "tiktok":
        case "youtube":
          d.social[o.field] = value;
          break;
        default:
          d[o.field] = value;
      }
      return `${FIELD_LABEL[o.field]}: ${value ? "atualizado" : "apagado"}`;
    }
    case "gallery_add":
      if (d.gallery.length >= LIMITS.gallery)
        throw new Rejected(
          `A galeria já tem ${LIMITS.gallery} fotos. Remova uma antes de adicionar outra.`,
        );
      d.gallery.push({ id: newId(), path: o.photo, caption: o.caption.trim() });
      return `Galeria: foto ${d.gallery.length} adicionada`;
    case "gallery_update": {
      const i = indexOf(d.gallery, o.id);
      const item = d.gallery[i]!;
      if (o.photo !== undefined) item.path = o.photo;
      if (o.caption !== undefined) item.caption = o.caption.trim();
      if (o.position !== undefined) moveTo(d.gallery, i, o.position);
      if (o.position !== undefined)
        return `Galeria: foto ${i + 1} movida para a posição ${d.gallery.indexOf(item) + 1}`;
      return `Galeria: ${o.photo !== undefined ? "foto" : "legenda da foto"} ${i + 1} trocada`;
    }
    case "gallery_remove":
      d.gallery.splice(indexOf(d.gallery, o.id), 1);
      return "Galeria: foto removida";
    case "team_add":
      if (d.team.length >= LIMITS.team)
        throw new Rejected(`O site mostra até ${LIMITS.team} barbeiros.`);
      d.team.push({ id: newId(), name: o.name.trim(), role: o.role.trim(), photo: o.photo });
      return `Equipe: ${o.name.trim()} entrou no site`;
    case "team_update": {
      const i = indexOf(d.team, o.id);
      const member = d.team[i]!;
      const before = member.name;
      if (o.name !== undefined) member.name = o.name.trim();
      if (o.role !== undefined) member.role = o.role.trim();
      if (o.photo !== undefined) member.photo = o.photo;
      if (o.position !== undefined) moveTo(d.team, i, o.position);
      if (o.photo !== undefined)
        return `Equipe: foto de ${member.name} ${o.photo ? "trocada" : "removida"}`;
      if (o.name !== undefined) return `Equipe: ${before} agora é ${member.name}`;
      if (o.role !== undefined) return `Equipe: especialidade de ${member.name} atualizada`;
      return `Equipe: ${member.name} mudou de posição`;
    }
    case "team_remove": {
      const [member] = d.team.splice(indexOf(d.team, o.id), 1);
      return `Equipe: ${member!.name} saiu do site`;
    }
    case "highlights_set":
      d.highlights = o.items;
      return o.summary;
  }
}

/** WCAG contrast between the two brand colors; below 3 the button text gets hard to read. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
