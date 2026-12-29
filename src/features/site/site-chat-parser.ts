import { brl, COLOR_PRESETS } from "./model";
import { parsePriceToCents, type SiteDraft } from "./schemas";
import {
  FIELD_LABEL,
  luminance,
  updateServiceAction,
  type ChatService,
  type ImageTarget,
  type ServiceAction,
  type SiteOperation,
  type SocialField,
  type TextField,
} from "./site-chat";

/* Understands the owner's messages with fixed rules: no AI, no external call, no cost.
   When something is missing it asks, and `pending` carries the question to the next message. */

type PhotoTarget = ImageTarget | "gallery" | { member: string };

export type Pending =
  | { kind: "place_photo"; photos: string[] }
  | { kind: "need_photo"; target: PhotoTarget }
  | { kind: "which_barber"; action: "photo" | "remove"; photo: string | null }
  | { kind: "new_barber"; photo: string | null }
  | { kind: "barber_text"; id: string; field: "name" | "role" }
  | { kind: "value"; field: TextField }
  | { kind: "color" }
  | { kind: "which_photo"; action: "remove" | "caption"; caption?: string }
  | { kind: "caption"; id: string }
  | { kind: "highlight" }
  | { kind: "remove_highlight" }
  | { kind: "service"; change: ServiceChange }
  | { kind: "price"; id: string }
  | { kind: "new_service" };

interface ServiceChange {
  price?: number;
  duration?: number;
  active?: boolean;
  remove?: boolean;
}

export interface ChatTurn {
  reply: string;
  operations: SiteOperation[];
  services: ServiceAction[];
  /** Quick replies; tapping one sends it as a message. */
  choices: string[];
  showGallery: boolean;
  pending: Pending | null;
}

export interface ChatContext {
  draft: SiteDraft;
  services: ChatService[];
  /** Photos attached to this message. */
  photos: string[];
  /** Photos of the last message that had any ("usa essa mesma foto no banner"). */
  lastPhotos: string[];
  pending: Pending | null;
}

export const MENU = [
  "Adicionar foto na galeria",
  "Trocar banner",
  "Trocar logo",
  "Mudar cores",
  "Trocar foto de barbeiro",
  "Mudar legenda",
  "Mudar slogan",
  "Mudar preço",
];
const PLACES = ["Galeria", "Banner", "Logo", "Foto de barbeiro", "Seção Sobre"];

const turn = (reply: string, extra: Partial<ChatTurn> = {}): ChatTurn => ({
  reply,
  operations: [],
  services: [],
  choices: [],
  showGallery: false,
  pending: null,
  ...extra,
});
const change = (...operations: SiteOperation[]) => turn("", { operations });

/* ---------- Text helpers ---------- */

/** Lowercase without accents, keeping the same length so indexes match the original text. */
export function plain(text: string): string {
  return Array.from({ length: text.length }, (_, i) => {
    const c = text[i]!.normalize("NFD")[0]!.toLowerCase();
    return c.length === 1 ? c : text[i]!;
  }).join("");
}

const REMOVE = /\b(remov\w*|exclu\w*|apag\w*|tir(a|ar|e|em)|delet\w*|retir\w*)\b/;
const ADD =
  /\b(adicion\w*|coloc\w*|coloqu\w*|poe|por|bota\w*|inclu\w*|anex\w*|nov[oa]s?|cadastr\w*|cri(a|ar|e)|acrescent\w*)\b/;
const REPLACE = /\b(troc\w*|troqu\w*|substitu\w*|mud\w*|alter\w*)\b/;
const PHOTO = /\b(fotos?|imagem|imagens)\b/;
const ORDINALS = [
  "primeir",
  "segund",
  "terceir",
  "quart",
  "quint",
  "sext",
  "setim",
  "oitav",
  "non",
  "decim",
];

function numbersIn(n: string, last: number): number[] {
  const found: number[] = [];
  for (const m of n.matchAll(/\b(\d{1,2})[ao]?\b|\b([a-z]+[ao])\b/g)) {
    if (m[1]) found.push(Number(m[1]));
    else if (m[2] === "ultima" || m[2] === "ultimo") found.push(last);
    else {
      const i = ORDINALS.indexOf(m[2]!.slice(0, -1));
      if (i >= 0) found.push(i + 1);
    }
  }
  return found;
}

interface Value {
  value: string;
  start: number;
  end: number;
}

/** The new text in a request: quoted, after ":", or after "para"/"é". */
function valueIn(text: string, from = 0): Value | null {
  const cut = (start: number, end = text.length): Value | null => {
    const value = text.slice(start, end).trim();
    return value ? { value, start, end } : null;
  };
  const quoted = /["“”]([^"“”]+)["“”]/.exec(text);
  if (quoted) return cut(quoted.index + 1, quoted.index + 1 + quoted[1]!.length);
  const rest = text.slice(from);
  const separator = /:(?!\/\/|\d\d\b)\s*|(?:^|\s)(?:para|pra|é|eh)\s+/i.exec(rest);
  return separator ? cut(from + separator.index + separator[0].length) : null;
}

/** Caption sent along with a photo, also without punctuation: "na galeria com a legenda degradê". */
function captionIn(text: string, n: string): Value | null {
  const marked = valueIn(text);
  if (marked) return marked;
  const intro = /\blegenda\s+(?:(?:de|dela|sendo)\s+)?/.exec(n);
  if (!intro) return null;
  const start = intro.index + intro[0].length;
  const tail = n.slice(start).search(/(^|[\s,]+)(na|no|pra|para)\s+(a\s+)?(galeria|site)\b/);
  const end = tail < 0 ? text.length : start + tail;
  const value = text.slice(start, end).trim();
  return value ? { value, start, end } : null;
}

const without = (n: string, v: Value | null) =>
  v ? n.slice(0, v.start) + " ".repeat(v.end - v.start) + n.slice(v.end) : n;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hasWords = (n: string, words: string) =>
  new RegExp(`(^|[^a-z0-9])${escape(words)}($|[^a-z0-9])`).test(n);

/** Items named in the message: full name first, then any distinctive word of it. */
function named<T extends { name: string }>(n: string, items: T[], minWord: number): T[] {
  const full = items.filter((i) => plain(i.name).trim() && hasWords(n, plain(i.name).trim()));
  if (full.length) {
    const longest = Math.max(...full.map((i) => i.name.trim().length));
    return full.filter((i) => i.name.trim().length === longest);
  }
  return items.filter((i) =>
    plain(i.name)
      .split(/[^a-z0-9]+/)
      .some((w) => w.length >= minWord && hasWords(n, w)),
  );
}

/* ---------- Colors ---------- */

const COLORS: [RegExp, string][] = [
  [/azul[- ](marinho|escur[oa])/, "#14213d"],
  [/azul[- ]clar[oa]/, "#7fb2e5"],
  [/verde[- ](escur[oa]|ingles|musgo)/, "#1d2a22"],
  [/verde[- ]clar[oa]/, "#8fcf9b"],
  [/cinza[- ]escur[oa]|grafite|chumbo/, "#2b2d31"],
  [/cinza[- ]clar[oa]/, "#d5d7db"],
  [/vermelh[oa][- ]escur[oa]/, "#7a1420"],
  [/marrom[- ]escur[oa]/, "#2a1d15"],
  [/dourad[oa]s?|ouro/, "#c8a24a"],
  [/pratead[oa]s?|prata/, "#c0c4cc"],
  [/cobre|bronze/, "#c27a43"],
  [/pret[oa]s?/, "#121212"],
  [/branc[oa]s?/, "#ffffff"],
  [/marfim|creme/, "#e6d8b8"],
  [/bege|madeira/, "#d2b48c"],
  [/vinho|bordo/, "#6b1a2a"],
  [/vermelh[oa]s?/, "#c62828"],
  [/laranja/, "#e67e22"],
  [/amarel[oa]s?/, "#f2c230"],
  [/verdes?/, "#2e8b57"],
  [/turquesa/, "#2ab7a9"],
  [/azu(l|is)/, "#2f6fd6"],
  [/rox[oa]s?|lilas/, "#7b4bb7"],
  [/rosa/, "#e0679a"],
  [/marro(m|ns)/, "#6b4423"],
  [/cinzas?/, "#8a8d93"],
];

function colorsIn(n: string): { hex: string; index: number }[] {
  const found: { hex: string; index: number }[] = [];
  let rest = n.replace(/#[0-9a-f]{6}\b/g, (hex, index: number) => {
    found.push({ hex, index });
    return " ".repeat(hex.length);
  });
  for (const [name, hex] of COLORS)
    rest = rest.replace(new RegExp(`\\b(?:${name.source})\\b`, "g"), (m, ...args) => {
      const index = args.find((a): a is number => typeof a === "number")!;
      found.push({ hex, index });
      return " ".repeat(m.length);
    });
  return found.sort((a, b) => a.index - b.index);
}

function colorChange(n: string): ChatTurn | null {
  const preset = COLOR_PRESETS.find((p) => hasWords(n, plain(p.name)));
  if (preset)
    return change({ op: "set_colors", primary: preset.primary, secondary: preset.secondary });
  const colors = colorsIn(n);
  const first = colors[0];
  if (!first) return null;
  const isBackground = (c: { index: number }) =>
    /\b(fundo|topo|secundaria)\b[^,;]*$/.test(
      n.slice(0, c.index).replace(/.*\b(destaque|bota?o|botoes|letras?|principal)\b/, ""),
    );
  const second = colors[1];
  if (!second)
    return isBackground(first)
      ? change({ op: "set_colors", secondary: first.hex })
      : turn("Para mudar o fundo, diga por exemplo “fundo preto”.", {
          operations: [{ op: "set_colors", primary: first.hex }],
        });
  // "preto e dourado": the darker one becomes the background, unless the message says otherwise.
  const firstIsBackground =
    isBackground(first) && !/\bfundo\b/.test(n.slice(first.index, second.index))
      ? true
      : /\bfundo\b/.test(n.slice(first.index, second.index))
        ? false
        : luminance(first.hex) <= luminance(second.hex);
  const [bg, main] = firstIsBackground ? [first, second] : [second, first];
  return change({ op: "set_colors", primary: main.hex, secondary: bg.hex });
}

const askColor = () =>
  turn("Qual cor? Escreva, por exemplo, “preto e dourado” ou “fundo azul marinho”. Ou escolha:", {
    choices: COLOR_PRESETS.map((p) => p.name),
    pending: { kind: "color" },
  });

/* ---------- Texts and contact ---------- */

const FIELDS: [RegExp, TextField][] = [
  [/\bnome (da|do|de) (minha |meu )?(barbearia|site|loja|salao|empresa)\b/, "name"],
  [/\bslogan\b|\bfrase\b/, "tagline"],
  [/\btitulo\b.*\bsobre\b/, "about_title"],
  [/\b(texto|descricao|historia)\b|\bsecao sobre\b|\bsobre (a|nos)\b/, "about_text"],
  [/\benderecos?\b/, "address"],
  [/\bwhats ?(app)?\b|\bzap\b/, "whatsapp"],
  [/\btelefone\b/, "phone"],
  [/\be-?mail\b/, "email"],
  [/\binsta(gram)?\b/, "instagram"],
  [/\bface(book)?\b/, "facebook"],
  [/\btik ?tok\b/, "tiktok"],
  [/\byou ?tube\b/, "youtube"],
];
const SOCIAL: Record<SocialField, string> = {
  instagram: "https://instagram.com/",
  facebook: "https://facebook.com/",
  tiktok: "https://tiktok.com/@",
  youtube: "https://youtube.com/@",
};
const isSocial = (f: TextField): f is SocialField => f in SOCIAL;

/** Finds a phone, e-mail or profile anywhere in the message; other fields need explicit text. */
function contactIn(field: TextField, text: string): string | null {
  if (field === "phone" || field === "whatsapp")
    return /[+(]?\d[\d\s().-]{7,}\d/.exec(text)?.[0] ?? null;
  if (field === "email") return /[^\s@:<>"]+@[^\s@]+\.[^\s@,;"]+/.exec(text)?.[0] ?? null;
  if (!isSocial(field)) return null;
  const url = /(?:https?:\/\/|www\.)[^\s"]+/i.exec(text)?.[0];
  if (url) return `https://${url.replace(/^https?:\/\//i, "")}`;
  const handle = /@([\w.-]+)/.exec(text)?.[1];
  return handle ? SOCIAL[field] + handle : null;
}

function fieldValue(field: TextField, text: string): string {
  const contact = contactIn(field, text);
  if (contact) return contact;
  const value = text.trim().replace(/^["“”]|["“”]$/g, "");
  // A bare profile name ("minhabarbearia") also becomes a link; anything else is validated later.
  return isSocial(field) && /^[\w.-]+$/.test(value) ? SOCIAL[field] + value : value;
}

function textChange(text: string, n: string): ChatTurn | null {
  for (const [pattern, field] of FIELDS) {
    const match = pattern.exec(n);
    if (!match) continue;
    const contact = contactIn(field, text);
    const value = contact ?? valueIn(text, match.index + match[0].length)?.value;
    if (value) return change({ op: "set_text", field, value: contact ?? fieldValue(field, value) });
    if (REMOVE.test(n)) return change({ op: "set_text", field, value: "" });
    return turn(`Certo. Escreva como deve ficar: ${FIELD_LABEL[field]}.`, {
      choices: ["Cancelar"],
      pending: { kind: "value", field },
    });
  }
  return null;
}

/* ---------- Photos ---------- */

const IMAGE_NAME: Record<ImageTarget, string> = {
  logo: "a logo",
  banner: "o banner",
  about: "a seção Sobre",
};

function placeIn(n: string): ImageTarget | "gallery" | null {
  if (/\blogo(tipo|marca)?\b/.test(n)) return "logo";
  if (/\bgaleria\b|\bportfolio\b/.test(n)) return "gallery";
  if (/\bbanner\b|\bfundo\b|\bcapa\b|\btopo\b/.test(n)) return "banner";
  if (/\bsobre\b/.test(n)) return "about";
  return null;
}

function placePhotos(target: PhotoTarget, photos: string[], caption = ""): ChatTurn {
  if (target === "gallery")
    return turn(caption ? "" : "Se quiser uma legenda, diga “legenda da última foto: ...”.", {
      operations: photos.map((photo) => ({ op: "gallery_add", photo, caption })),
    });
  if (photos.length > 1)
    return turn("Aqui cabe uma foto só. Envie novamente apenas a foto que você quer usar.", {
      pending: { kind: "need_photo", target },
    });
  const photo = photos[0]!;
  return change(
    typeof target === "object"
      ? { op: "team_update", id: target.member, photo }
      : { op: "set_image", target, photo },
  );
}

const askPhoto = (target: PhotoTarget, name: string) =>
  turn(`Envie a foto para ${name} pelo botão de imagem aqui embaixo.`, {
    pending: { kind: "need_photo", target },
  });

function askGalleryItem(ctx: ChatContext, action: "remove" | "caption", caption?: string) {
  if (!ctx.draft.gallery.length) return turn("A galeria ainda não tem fotos.");
  return turn("Qual foto? Escreva o número que aparece nela.", {
    showGallery: true,
    pending: { kind: "which_photo", action, ...(caption ? { caption } : {}) },
  });
}

function captionFor(ctx: ChatContext, number: number, caption?: string): ChatTurn {
  const item = ctx.draft.gallery[number - 1];
  if (!item) return askGalleryItem(ctx, "caption", caption);
  if (caption !== undefined) return change({ op: "gallery_update", id: item.id, caption });
  return turn(`Qual é a nova legenda da foto ${number}?`, {
    choices: ["Cancelar"],
    pending: { kind: "caption", id: item.id },
  });
}

function removeFromGallery(ctx: ChatContext, numbers: number[]): ChatTurn {
  const ids = [...new Set(numbers)].map((i) => ctx.draft.gallery[i - 1]?.id);
  if (!ids.length || ids.some((id) => !id)) return askGalleryItem(ctx, "remove");
  return change(...ids.map((id) => ({ op: "gallery_remove" as const, id: id! })));
}

/* ---------- Team ---------- */

const barbers = (ctx: ChatContext) => ctx.draft.team.map((t) => t.name);

function askBarber(ctx: ChatContext, action: "photo" | "remove", photo: string | null) {
  if (!ctx.draft.team.length && action === "remove") return turn("Ainda não há barbeiros no site.");
  return turn("Qual barbeiro?", {
    choices: [...barbers(ctx), ...(action === "photo" ? ["Novo barbeiro"] : [])],
    pending: { kind: "which_barber", action, photo },
  });
}
const askNewBarber = (photo: string | null) =>
  turn("Qual é o nome do barbeiro?", {
    choices: ["Cancelar"],
    pending: { kind: "new_barber", photo },
  });

function barberNameIn(text: string, n: string): string | null {
  const intro =
    /\b(?:chamad[oa]|nome (?:dele|dela)(?: e)?)\s+|\bbarbeir[oa]\s*:?\s+(?:nov[oa]\s+)?(?:chamad[oa]\s+|:\s*)?/.exec(
      n,
    );
  if (!intro) return null;
  const start = intro.index + intro[0].length;
  const end = n.slice(start).search(/[,.;:]|\s(com|na|no|para|e|especialista|nessa|nesta)\s|$/);
  const name = text.slice(start, start + end).trim();
  const filler =
    /^(na|no|com|para|pra|nov[oa]|ess[ea]|est[ea]|aqui|do|da|de|em|por|ao|chamad[oa]|com)\b/;
  return name.length >= 2 && !filler.test(plain(name)) ? name : null;
}

const addBarber = (name: string, photo: string | null) =>
  turn("Ele aparece no site. Para receber agendamentos, convide-o também no menu Equipe.", {
    operations: [{ op: "team_add", name, role: "", photo }],
  });

function teamChange(ctx: ChatContext, text: string, n: string): ChatTurn | null {
  const about = /\bbarbeir[oa]s?\b|\bequipe\b|\bprofissiona(l|is)\b/.test(n);
  const v = valueIn(text);
  const members = named(without(n, v), ctx.draft.team, 3);
  const wantsPhoto = PHOTO.test(n);
  const field = /\bespecialidade\b|\bfuncao\b|\bcargo\b/.test(n)
    ? "role"
    : /\bnome\b/.test(n)
      ? "name"
      : null;
  const [member] = members;

  if (about && ADD.test(n) && !members.length && !wantsPhoto) {
    const name = barberNameIn(text, n);
    return name ? addBarber(name, null) : askNewBarber(null);
  }
  if (member && members.length === 1) {
    if (wantsPhoto && !/\bgaleria\b/.test(n))
      return REMOVE.test(n)
        ? change({ op: "team_update", id: member.id, photo: null })
        : askPhoto({ member: member.id }, member.name);
    if (field)
      return v
        ? change({ op: "team_update", id: member.id, [field]: v.value })
        : turn(
            field === "name"
              ? `Qual é o novo nome de ${member.name}?`
              : `Qual é a especialidade de ${member.name}?`,
            {
              choices: ["Cancelar"],
              pending: { kind: "barber_text", id: member.id, field },
            },
          );
    if (REMOVE.test(n)) return change({ op: "team_remove", id: member.id });
    const [position] = numbersIn(n, ctx.draft.team.length);
    if (position && /\b(lugar|posicao|em|mov\w*|pass\w*)\b/.test(n))
      return change({ op: "team_update", id: member.id, position });
  }
  if (!about) return null;
  if (REMOVE.test(n) && !wantsPhoto) return askBarber(ctx, "remove", null);
  if (wantsPhoto) return askBarber(ctx, "photo", null);
  return turn("O que você quer mudar nos barbeiros?", {
    choices: ["Adicionar barbeiro", "Trocar foto de barbeiro", "Remover barbeiro"],
  });
}

/* ---------- Highlights ---------- */

function addHighlight(ctx: ChatContext, text: string): ChatTurn {
  const [title = "", ...rest] = text.split(/\s+[-–—]\s+|:\s+/);
  return change({
    op: "highlights_set",
    items: [...ctx.draft.highlights, { title: title.trim(), text: rest.join(" - ").trim() }],
    summary: `Diferencial adicionado: ${title.trim()}`,
  });
}

function removeHighlight(ctx: ChatContext, n: string): ChatTurn | null {
  const list = ctx.draft.highlights;
  let i = list.findIndex((h) => hasWords(n, plain(h.title).trim()));
  if (i < 0) i = (numbersIn(n, list.length)[0] ?? 0) - 1;
  const item = list[i];
  if (!item) return null;
  return change({
    op: "highlights_set",
    items: list.filter((_, x) => x !== i),
    summary: `Diferencial removido: ${item.title}`,
  });
}

function highlightChange(ctx: ChatContext, text: string, n: string): ChatTurn | null {
  if (!/\bdiferencia(l|is)\b/.test(n)) return null;
  if (REMOVE.test(n)) {
    if (!ctx.draft.highlights.length) return turn("Ainda não há diferenciais no site.");
    return (
      removeHighlight(ctx, n) ??
      turn("Qual diferencial devo remover?", {
        choices: ctx.draft.highlights.map((h) => h.title),
        pending: { kind: "remove_highlight" },
      })
    );
  }
  const v = valueIn(text);
  return v
    ? addHighlight(ctx, v.value)
    : turn("Escreva o diferencial assim: Café grátis - Sempre quentinho enquanto você espera.", {
        choices: ["Cancelar"],
        pending: { kind: "highlight" },
      });
}

/* ---------- Services (always confirmed by the owner before running) ---------- */

const MONEY =
  /(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d.,]*\d|\s*min)/g;

function moneyIn(n: string): number | undefined {
  // The last number wins: "de 40 para 45".
  const last = [...n.matchAll(MONEY)].at(-1)?.[1];
  const cents = last ? parsePriceToCents(last.replace(/\.(?=\d{3})/g, "")) : null;
  return cents ?? undefined;
}

function serviceAction(service: ChatService, c: ServiceChange): ChatTurn {
  if (c.remove)
    return turn("", {
      services: [{ kind: "remove", id: service.id, summary: `Excluir o serviço ${service.name}` }],
    });
  if (c.duration !== undefined && (c.duration < 5 || c.duration > 480))
    return turn("A duração deve ficar entre 5 e 480 minutos.");
  const values = {
    ...(c.price !== undefined ? { price_cents: c.price } : {}),
    ...(c.duration !== undefined ? { duration_min: c.duration } : {}),
    ...(c.active !== undefined ? { active: c.active } : {}),
  };
  if (Object.keys(values).length)
    return turn("", { services: [updateServiceAction(service, values)] });
  return turn(`${service.name} custa ${brl(service.price_cents)}. Qual é o novo preço?`, {
    choices: ["Cancelar"],
    pending: { kind: "price", id: service.id },
  });
}

function newService(text: string, n: string): ChatTurn {
  const price = moneyIn(n);
  const duration = /(\d{1,3})\s*min/.exec(n)?.[1];
  const firstNumber = n.search(/(r\$\s*)?\d/);
  const name = text
    .slice(0, firstNumber < 0 ? undefined : firstNumber)
    .replace(/^[\s:]*(chamad[oa]|de)?\s+/i, "")
    .replace(/[\s,:-]*(\b(por|a|de|custa|custando|valor|preço|no valor de))*[\s,:-]*$/i, "")
    .trim();
  if (price === undefined || name.length < 2 || name.length > 80)
    return turn("Escreva o nome e o preço do novo serviço. Exemplo: Barba 30,00", {
      choices: ["Cancelar"],
      pending: { kind: "new_service" },
    });
  return turn("", {
    services: [
      {
        kind: "create",
        summary: `Novo serviço: ${name} por ${brl(price)}`,
        values: {
          name,
          description: "",
          price_cents: price,
          duration_min: duration ? Math.min(Math.max(Number(duration), 5), 480) : null,
          active: true,
        },
      },
    ],
  });
}

function serviceChange(ctx: ChatContext, text: string, n: string): ChatTurn | null {
  const about = /\b(precos?|valor(es)?|custa\w*|reais|servicos?)\b|r\$/.test(n);
  const matches = named(n, ctx.services, 4);
  const created = /\b(nov[oa]|adicion\w*|cri(a|ar|e)|cadastr\w*|inclu\w*)\b.*?\bservico\b/.exec(n);
  if (created) {
    const start = created[0].length + created.index;
    return newService(` ${text.slice(start)}`, ` ${n.slice(start)}`);
  }
  // Digits that belong to the service name ("Corte 2 em 1") are not a price.
  const rest = matches.reduce((acc, s) => acc.replace(plain(s.name).trim(), " "), n);
  const price = moneyIn(rest);
  const duration = /(\d{1,3})\s*min/.exec(rest)?.[1];
  const hide = /\b(escond\w*|ocult\w*|desativ\w*)\b/.test(n);
  const show = /\b(mostr\w*|exib\w*|ativ(a|ar|e)|reativ\w*)\b/.test(n);
  const c: ServiceChange = {
    ...(price !== undefined ? { price } : {}),
    ...(duration ? { duration: Number(duration) } : {}),
    ...(hide ? { active: false } : show ? { active: true } : {}),
    ...(REMOVE.test(n) ? { remove: true } : {}),
  };
  if (!about && (!matches.length || !Object.keys(c).length)) return null;
  if (matches.length === 1) return serviceAction(matches[0]!, c);
  if (!ctx.services.length)
    return turn("Ainda não há serviços. Escreva o nome e o preço. Exemplo: Corte 40,00", {
      pending: { kind: "new_service" },
    });
  return turn("Qual serviço?", {
    choices: [...(matches.length ? matches : ctx.services).map((s) => s.name), "Novo serviço"],
    pending: { kind: "service", change: c },
  });
}

/* ---------- Conversation ---------- */

export function interpret(message: string, ctx: ChatContext): ChatTurn {
  const text = message.normalize("NFC").trim();
  const n = plain(text);
  const { pending } = ctx;

  if (pending && !ctx.photos.length && /^(cancela\w*|deixa( pra la)?|esquece|nada)[.!]?$/.test(n))
    return turn("Tudo bem, não mudei nada.");

  if (ctx.photos.length) return withPhotos(ctx, text, n, ctx.photos);
  if (pending) {
    const answered = answer(ctx, pending, text, n);
    if (answered) return answered;
  }
  return command(ctx, text, n);
}

const MENU_COMMANDS = new Set(MENU.map(plain));
/** "não quero remover o João": a refusal, never a request. */
const REFUSAL =
  /^(eu )?nao (quero|queria|precisa\w*|e (para|pra)|remov\w*|exclu\w*|apag\w*|tir\w*|delet\w*|retir\w*|troc\w*|troqu\w*|mud\w*|alter\w*|coloc\w*|coloqu\w*|adicion\w*)\b/;
/** A new request typed where a person's name was expected. */
const REQUEST =
  /^(eu )?(quer(o|ia)|troc(a|ar|ue)|mud(a|ar|e)|remov(e|er|a)|apag(a|ar|ue)|tir(a|ar|e)|coloc(a|ar)|coloque|adicion(a|ar|e))\b/;

/** The message answers the last question; null when it does not look like an answer. */
function answer(ctx: ChatContext, pending: Pending, text: string, n: string): ChatTurn | null {
  if (MENU_COMMANDS.has(n)) return null;
  const expectsName =
    pending.kind === "new_barber" || (pending.kind === "barber_text" && pending.field === "name");
  if (expectsName && (REQUEST.test(n) || REFUSAL.test(n))) return null;
  switch (pending.kind) {
    case "place_photo":
      return placeIn(n) || /\bbarbeir/.test(n) || named(n, ctx.draft.team, 3).length
        ? withPhotos(ctx, text, n, pending.photos)
        : null;
    case "need_photo":
      return null;
    case "which_barber": {
      if (/\bnov[oa]\b/.test(n) && pending.action === "photo") {
        const name = barberNameIn(text, n);
        return name ? addBarber(name, pending.photo) : askNewBarber(pending.photo);
      }
      const found = named(n, ctx.draft.team, 3);
      if (found.length !== 1) return null;
      const { id, name } = found[0]!;
      if (pending.action === "remove") return change({ op: "team_remove", id });
      return pending.photo
        ? change({ op: "team_update", id, photo: pending.photo })
        : askPhoto({ member: id }, name);
    }
    case "new_barber":
      return addBarber(barberNameIn(text, n) ?? text, pending.photo);
    case "barber_text":
      return change({ op: "team_update", id: pending.id, [pending.field]: text });
    case "value":
      return change({
        op: "set_text",
        field: pending.field,
        value: fieldValue(pending.field, text),
      });
    case "color":
      return colorChange(n);
    case "which_photo": {
      const numbers = numbersIn(n, ctx.draft.gallery.length);
      if (!numbers.length) return null;
      return pending.action === "remove"
        ? removeFromGallery(ctx, numbers)
        : captionFor(ctx, numbers[0]!, pending.caption);
    }
    case "caption":
      return change({ op: "gallery_update", id: pending.id, caption: text });
    case "highlight":
      return addHighlight(ctx, text);
    case "remove_highlight":
      return removeHighlight(ctx, n);
    case "service": {
      if (/\bnovo servico\b/.test(n)) return null;
      const found = named(n, ctx.services, 4);
      return found.length === 1 ? serviceAction(found[0]!, pending.change) : null;
    }
    case "price": {
      const service = ctx.services.find((s) => s.id === pending.id);
      const price = moneyIn(n);
      return service && price !== undefined ? serviceAction(service, { price }) : null;
    }
    case "new_service":
      return newService(` ${text}`, ` ${n}`);
  }
}

function withPhotos(ctx: ChatContext, text: string, n: string, photos: string[]): ChatTurn {
  if (REFUSAL.test(n))
    return turn("Certo. Onde você quer usar a foto?", {
      choices: PLACES,
      pending: { kind: "place_photo", photos },
    });
  const v = /\blegenda\b/.test(n) || /["“”]/.test(text) ? captionIn(text, n) : null;
  const rest = without(n, v);
  const place = placeIn(rest);
  if (place === "gallery") {
    const [number] = REPLACE.test(rest) ? numbersIn(rest, ctx.draft.gallery.length) : [];
    const item = number ? ctx.draft.gallery[number - 1] : undefined;
    if (item && photos.length === 1)
      return change({
        op: "gallery_update",
        id: item.id,
        photo: photos[0]!,
        ...(v ? { caption: v.value } : {}),
      });
    return placePhotos("gallery", photos, v?.value);
  }
  if (place) return placePhotos(place, photos);

  const members = named(rest, ctx.draft.team, 3);
  if (members.length === 1) return placePhotos({ member: members[0]!.id }, photos);
  if (members.length || /\bbarbeir|\bequipe\b|\bprofissiona/.test(rest)) {
    if (photos.length > 1) return turn("Envie uma foto por vez para os barbeiros.");
    const name = members.length ? null : barberNameIn(text, n);
    if (name) return addBarber(name, photos[0]!);
    return !members.length && /\bnov[oa]\b/.test(rest)
      ? askNewBarber(photos[0]!)
      : askBarber(ctx, "photo", photos[0]!);
  }
  // "cortes" alone also means the gallery, but only after the more specific places.
  if (/\bcortes?\b|\blegenda\b/.test(rest)) return placePhotos("gallery", photos, v?.value);
  if (ctx.pending?.kind === "need_photo") return placePhotos(ctx.pending.target, photos);
  if (ctx.pending?.kind === "which_barber" && photos.length === 1)
    return askBarber(ctx, "photo", photos[0]!);
  return turn("Onde você quer usar?", {
    choices: PLACES,
    pending: { kind: "place_photo", photos },
  });
}

function command(ctx: ChatContext, text: string, n: string): ChatTurn {
  if (REFUSAL.test(n))
    return turn("Tudo bem, não mudei nada. Se quiser outra mudança, escreva só o que devo fazer.");
  if (/^(publi\w+|pode publicar)\b/.test(n))
    return turn("Para colocar no ar, toque no botão Publicar no site.");
  if (/^(desfaz\w*|volta\w*)\b/.test(n))
    return turn("Toque em Desfazer, logo abaixo da última alteração.");

  // Reusing the last photo: "usa essa mesma foto no banner".
  const place = placeIn(n);
  if (
    ctx.lastPhotos.length &&
    !REMOVE.test(n) &&
    /\b(ess[ae]s?|est[ae]s?|nel[ae]|ela|mesma)\b/.test(n) &&
    (PHOTO.test(n) || /\bel[ae]\b/.test(n)) &&
    (place || named(n, ctx.draft.team, 3).length || /\bbarbeir/.test(n))
  )
    return withPhotos(ctx, text, n, ctx.lastPhotos);

  if (/\blegendas?\b/.test(n)) {
    const v = valueIn(text, n.indexOf("legenda"));
    const [number] = numbersIn(without(n, v), ctx.draft.gallery.length);
    const caption = v?.value ?? (REMOVE.test(n) ? "" : undefined);
    return number ? captionFor(ctx, number, caption) : askGalleryItem(ctx, "caption", caption);
  }

  if (!PHOTO.test(n)) {
    const texts = textChange(text, n);
    if (texts) return texts;
  }
  const team = teamChange(ctx, text, n) ?? highlightChange(ctx, text, n);
  if (team) return team;

  if (/\bcor(es)?\b/.test(n)) return colorChange(n) ?? askColor();
  if (!PHOTO.test(n) && /\b(site|fundo|topo|bota?o|botoes|destaque)\b/.test(n)) {
    const colors = colorChange(n);
    if (colors) return colors;
  }

  if (!PHOTO.test(n) && !place) {
    const service = serviceChange(ctx, text, n);
    if (service) return service;
  }

  if (place && place !== "gallery")
    return REMOVE.test(n)
      ? change({ op: "set_image", target: place, photo: null })
      : askPhoto(place, IMAGE_NAME[place]);
  if (place === "gallery" || PHOTO.test(n)) {
    const numbers = numbersIn(n, ctx.draft.gallery.length);
    if (REMOVE.test(n)) return removeFromGallery(ctx, numbers);
    const item = ctx.draft.gallery[(numbers[0] ?? 0) - 1];
    if (item && numbers[1])
      return change({ op: "gallery_update", id: item.id, position: numbers[1] });
    if (place === "gallery") return askPhoto("gallery", "a galeria");
  }
  if (/\b(horarios?|agenda\w*|financeiro|clientes?|comiss\w+)\b/.test(n))
    return turn("Isso fica em outro menu do painel. Por aqui eu mudo só o site.");
  return turn("Não entendi. Peça uma mudança por vez, ou escolha:", { choices: MENU });
}
