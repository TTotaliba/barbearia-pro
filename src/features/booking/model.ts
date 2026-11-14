import type { Database } from "@/integrations/supabase/types";
import { whatsappLink } from "@/features/barbershops/schemas";

export type AppointmentStatus = Database["public"]["Enums"]["appointment_status"];

/** 'scheduled' is the stored value for "Pendente de confirmação". */
export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  scheduled: "Pendente de confirmação",
  confirmed: "Confirmado",
  completed: "Concluído",
  cancel_requested: "Cancelamento solicitado",
  cancelled: "Cancelado",
  no_show: "Não compareceu",
};

export const STATUS_ORDER: AppointmentStatus[] = ["scheduled", "confirmed", "cancel_requested", "completed", "cancelled", "no_show"];

/** Mirrors the database rule: only cancelled and no-show free the time slot. */
export function occupiesSlot(status: AppointmentStatus): boolean {
  return status !== "cancelled" && status !== "no_show";
}

export const OPEN_STATUSES: AppointmentStatus[] = ["scheduled", "confirmed", "cancel_requested"];

export interface PublicAppointment {
  code: string;
  token: string;
  status: AppointmentStatus;
  starts_at: string;
  ends_at: string;
  client_name: string;
  service_name: string;
  price_cents: number;
  professional: string;
  shop: { name: string; slug: string; whatsapp: string | null; phone: string | null; timezone: string };
}

export interface BookingOptions {
  timezone: string;
  services: { id: string; name: string; description: string | null; price_cents: number }[];
  professionals: { id: string; name: string }[];
}

/* ---------------- Time zone helpers (all booking times use the shop's time zone) ---------------- */

const partsCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = partsCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", weekday: "short",
    });
    partsCache.set(tz, f);
  }
  return f;
}

/** Local date key (YYYY-MM-DD), time (HH:MM) and weekday (0=Sunday) of an instant in `tz`. */
export function zonedParts(value: Date | string, tz: string) {
  const d = typeof value === "string" ? new Date(value) : value;
  const p = Object.fromEntries(fmt(tz).formatToParts(d).map((x) => [x.type, x.value]));
  return {
    dateKey: `${p["year"]}-${p["month"]}-${p["day"]}`,
    time: `${p["hour"]}:${p["minute"]}`,
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p["weekday"] ?? ""),
    seconds: Number(p["second"] ?? 0),
  };
}

/** The UTC instant of a wall-clock date/time in `tz` (handles offsets and DST). */
export function zonedTimeToUtc(dateKey: string, time: string, tz: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number) as [number, number, number];
  const [hh, mm] = time.split(":").map(Number) as [number, number];
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const offsetAt = (ms: number) => {
    const p = zonedParts(new Date(ms), tz);
    const [py, pm, pd] = p.dateKey.split("-").map(Number) as [number, number, number];
    const [ph, pmin] = p.time.split(":").map(Number) as [number, number];
    return Date.UTC(py, pm - 1, pd, ph, pmin, p["second"]s) - ms;
  };
  let ts = guess - offsetAt(guess);
  ts = guess - offsetAt(ts);
  return new Date(ts);
}

export function todayKey(tz: string, now = new Date()): string {
  return zonedParts(now, tz).dateKey;
}

export function addDaysKey(key: string, n: number): string {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function weekdayOfKey(key: string): number {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** "sexta-feira, 6 de novembro" for a date key (no time zone shift). */
export function formatDateKey(key: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  return new Intl.DateTimeFormat("pt-BR", { ...opts, timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function groupSlotsByDay(slots: string[], tz: string): Map<string, { iso: string; time: string }[]> {
  const map = new Map<string, { iso: string; time: string }[]>();
  for (const iso of slots) {
    const { dateKey, time } = zonedParts(iso, tz);
    const list = map.get(dateKey) ?? [];
    list.push({ iso, time });
    map.set(dateKey, list);
  }
  return map;
}

/* ---------------- WhatsApp (wa.me links only; the client sends the message) ---------------- */

export function waUrl(digits: string, text: string): string {
  return `${whatsappLink(digits)}?text=${encodeURIComponent(text)}`;
}

function summary(a: PublicAppointment): string {
  const { dateKey, time } = zonedParts(a.starts_at, a.shop.timezone);
  return [
    `Nome: ${a.client_name}`,
    `Serviço: ${a.service_name}`,
    `Barbeiro: ${a.professional}`,
    `Data: ${formatDateKey(dateKey, { day: "2-digit", month: "2-digit", year: "numeric" })}`,
    `Horário: ${time}`,
    `Código: ${a.code}`,
  ].join("\n");
}

export function bookingWhatsappMessage(a: PublicAppointment): string {
  return `Olá, ${a.shop.name}! Acabei de solicitar um agendamento pelo site:\n\n${summary(a)}`;
}

export function cancelWhatsappMessage(a: PublicAppointment): string {
  return `Olá, ${a.shop.name}! Gostaria de solicitar o cancelamento do meu agendamento:\n\n${summary(a)}`;
}
