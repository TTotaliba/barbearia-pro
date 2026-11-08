import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { addDaysKey, todayKey, zonedTimeToUtc, type AppointmentStatus } from "./model";

export type Professional = Database["public"]["Functions"]["shop_professionals"]["Returns"][number];

export interface StaffAppointment {
  id: string;
  barber_id: string;
  client_id: string;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  price_cents: number;
  service_name: string | null;
  client_name: string | null;
  code: string | null;
  source: string;
  notes: string | null;
  created_at: string;
  clients: { name: string; phone: string | null; email: string | null; notes: string | null } | null;
}

const APPT_COLUMNS =
  "id, barber_id, client_id, starts_at, ends_at, status, price_cents, service_name, client_name, code, source, notes, created_at, clients(name, phone, email, notes)";

/** Time zone + professionals of a shop (members only; RPC enforces it). */
export const shopAgendaContextQuery = (shopId: string) =>
  queryOptions({
    queryKey: ["agenda-context", shopId],
    queryFn: async () => {
      const [settings, pros] = await Promise.all([
        supabase.from("barbershop_settings").select("timezone").eq("barbershop_id", shopId).single(),
        supabase.rpc("shop_professionals", { _shop: shopId }),
      ]);
      if (settings.error) throw settings.error;
      if (pros.error) throw pros.error;
      return { timezone: settings.data.timezone || "America/Sao_Paulo", professionals: pros.data ?? [] };
    },
  });

/** Appointments whose start is in [fromKey, toKey] (shop-local dates). RLS limits barbers to their own. */
export const appointmentsQuery = (shopId: string, tz: string, fromKey: string, toKey: string) =>
  queryOptions({
    queryKey: ["appointments", shopId, fromKey, toKey],
    refetchInterval: 20_000,
    queryFn: async (): Promise<StaffAppointment[]> => {
      const { data, error } = await supabase
        .from("appointments")
        .select(APPT_COLUMNS)
        .eq("barbershop_id", shopId)
        .gte("starts_at", zonedTimeToUtc(fromKey, "00:00", tz).toISOString())
        .lt("starts_at", zonedTimeToUtc(addDaysKey(toKey, 1), "00:00", tz).toISOString())
        .order("starts_at");
      if (error) throw error;
      return (data ?? []) as unknown as StaffAppointment[];
    },
  });

export const historyQuery = (shopId: string, mode: "upcoming" | "past") =>
  queryOptions({
    queryKey: ["appointments", shopId, "list", mode],
    refetchInterval: 30_000,
    queryFn: async (): Promise<StaffAppointment[]> => {
      const now = new Date().toISOString();
      let q = supabase.from("appointments").select(APPT_COLUMNS).eq("barbershop_id", shopId);
      q = mode === "upcoming" ? q.gte("starts_at", now).order("starts_at") : q.lt("starts_at", now).order("starts_at", { ascending: false });
      const { data, error } = await q.limit(300);
      if (error) throw error;
      return (data ?? []) as unknown as StaffAppointment[];
    },
  });

export const timeOffQuery = (shopId: string, tz: string, fromKey: string, toKey: string) =>
  queryOptions({
    queryKey: ["time-off", shopId, fromKey, toKey],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("time_off")
        .select("*")
        .eq("barbershop_id", shopId)
        .lt("starts_at", zonedTimeToUtc(addDaysKey(toKey, 1), "00:00", tz).toISOString())
        .gt("ends_at", zonedTimeToUtc(fromKey, "00:00", tz).toISOString())
        .order("starts_at");
      if (error) throw error;
      return data ?? [];
    },
  });

export const freeSlotsQuery = (professionalId: string, fromKey: string, toKey: string) =>
  queryOptions({
    queryKey: ["free-slots", professionalId, fromKey, toKey],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("staff_free_slots", { _professional: professionalId, _from: fromKey, _to: toKey });
      if (error) throw error;
      return (data ?? []).map((r) => ({ start: new Date(r.slot_start).toISOString(), end: new Date(r.slot_end).toISOString() }));
    },
  });

export interface AgendaIndicators {
  today: number;
  upcoming: number;
  pending: number;
  completedMonth: number;
  cancelledMonth: number;
}

export const indicatorsQuery = (shopId: string, tz: string, barberId: string | null) =>
  queryOptions({
    queryKey: ["appointments", shopId, "indicators", barberId ?? "all"],
    refetchInterval: 20_000,
    queryFn: async (): Promise<AgendaIndicators> => {
      const today = todayKey(tz);
      const startToday = zonedTimeToUtc(today, "00:00", tz).toISOString();
      const startTomorrow = zonedTimeToUtc(addDaysKey(today, 1), "00:00", tz).toISOString();
      const startMonth = zonedTimeToUtc(`${today.slice(0, 8)}01`, "00:00", tz).toISOString();
      const now = new Date().toISOString();
      const base = () => {
        const q = supabase.from("appointments").select("id", { count: "exact", head: true }).eq("barbershop_id", shopId);
        return barberId ? q.eq("barber_id", barberId) : q;
      };
      const open: AppointmentStatus[] = ["scheduled", "confirmed", "cancel_requested"];
      const res = await Promise.all([
        base().gte("starts_at", startToday).lt("starts_at", startTomorrow).not("status", "in", "(cancelled,no_show)"),
        base().gte("starts_at", now).in("status", open),
        base().gte("starts_at", now).eq("status", "scheduled"),
        base().gte("starts_at", startMonth).eq("status", "completed"),
        base().gte("starts_at", startMonth).eq("status", "cancelled"),
      ]);
      for (const r of res) if (r.error) throw r.error;
      const [a, b, c, d, e] = res.map((r) => r.count ?? 0) as [number, number, number, number, number];
      return { today: a, upcoming: b, pending: c, completedMonth: d, cancelledMonth: e };
    },
  });

export const clientHistoryQuery = (shopId: string, clientId: string) =>
  queryOptions({
    queryKey: ["appointments", shopId, "client", clientId],
    queryFn: async (): Promise<StaffAppointment[]> => {
      const { data, error } = await supabase
        .from("appointments")
        .select(APPT_COLUMNS)
        .eq("barbershop_id", shopId)
        .eq("client_id", clientId)
        .order("starts_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as unknown as StaffAppointment[];
    },
  });

export const clientsQuery = (shopId: string) =>
  queryOptions({
    queryKey: ["appointments", shopId, "clients"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("clients")
        .select("id, name, phone, email, notes, created_at, appointments(starts_at, status)")
        .eq("barbershop_id", shopId)
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

export async function setAppointmentStatus(id: string, status: AppointmentStatus) {
  const { error } = await supabase.rpc("staff_set_appointment_status", { _id: id, _status: status });
  if (error) throw new Error(error.message);
}

export async function rescheduleAppointment(id: string, startsAt: string, professionalId: string) {
  const { error } = await supabase.rpc("staff_reschedule_appointment", { _id: id, _starts_at: startsAt, _professional: professionalId });
  if (error) throw new Error(error.message);
}

/* ---------------- Availability ---------------- */

export const availabilityQuery = (shopId: string, membershipId: string, tz: string) =>
  queryOptions({
    queryKey: ["availability", membershipId],
    queryFn: async () => {
      const from = zonedTimeToUtc(todayKey(tz), "00:00", tz).toISOString();
      const [settings, weekly, timeOff, overrides] = await Promise.all([
        supabase.from("barber_settings").select("*").eq("membership_id", membershipId).maybeSingle(),
        supabase.from("barber_availability").select("*").eq("membership_id", membershipId).order("weekday"),
        supabase.from("time_off").select("*").eq("membership_id", membershipId).gt("ends_at", from).order("starts_at"),
        supabase.from("barber_date_overrides").select("*").eq("membership_id", membershipId).gte("date", todayKey(tz)).order("date").order("start_time"),
      ]);
      for (const r of [settings, weekly, timeOff, overrides]) if (r.error) throw r.error;
      return { shopId, settings: settings.data, weekly: weekly.data ?? [], timeOff: timeOff.data ?? [], overrides: overrides.data ?? [] };
    },
  });

export async function saveProfessionalSettings(membershipId: string, patch: { slot_minutes?: number; accepts_bookings?: boolean }) {
  const { data, error } = await supabase.from("barber_settings").update(patch).eq("membership_id", membershipId).select("membership_id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Você não tem permissão para alterar estes horários.");
}

export interface WeekdayInput {
  weekday: number;
  works: boolean;
  start: string;
  end: string;
  hasBreak: boolean;
  breakStart: string;
  breakEnd: string;
}

export async function saveWeeklySchedule(shopId: string, membershipId: string, days: WeekdayInput[]) {
  const off = days.filter((d) => !d.works).map((d) => d.weekday);
  if (off.length) {
    const { error } = await supabase.from("barber_availability").delete().eq("membership_id", membershipId).in("weekday", off);
    if (error) throw new Error(error.message);
  }
  const rows = days
    .filter((d) => d.works)
    .map((d) => ({
      barbershop_id: shopId,
      membership_id: membershipId,
      weekday: d.weekday,
      start_time: d.start,
      end_time: d.end,
      break_start: d.hasBreak ? d.breakStart : null,
      break_end: d.hasBreak ? d.breakEnd : null,
    }));
  if (rows.length) {
    const { error } = await supabase.from("barber_availability").upsert(rows, { onConflict: "membership_id,weekday" });
    if (error) throw new Error(error.message);
  }
}

export async function addTimeOff(shopId: string, membershipId: string, startsAt: string, endsAt: string, reason: string) {
  const { error } = await supabase
    .from("time_off")
    .insert({ barbershop_id: shopId, membership_id: membershipId, starts_at: startsAt, ends_at: endsAt, reason: reason.trim() || null });
  if (error) throw new Error(error.message);
}

export async function deleteTimeOff(id: string) {
  const { error } = await supabase.from("time_off").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function addOverride(shopId: string, membershipId: string, date: string, start: string, end: string, note: string) {
  const { error } = await supabase
    .from("barber_date_overrides")
    .insert({ barbershop_id: shopId, membership_id: membershipId, date, start_time: start, end_time: end, note: note.trim() || null });
  if (error) throw new Error(error.message);
}

export async function deleteOverride(id: string) {
  const { error } = await supabase.from("barber_date_overrides").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
