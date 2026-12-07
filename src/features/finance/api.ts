import { queryOptions } from "@tanstack/react-query";
import type { ReportTotals } from "./model";
import { supabase } from "@/integrations/supabase/client";
import type { EntryStatus, EntryType, PaymentMethod, Period } from "./model";

export interface FinanceCategory { id: string; name: string; type: EntryType; active: boolean }
export interface FinanceEntry {
  id: string;
  type: EntryType;
  description: string;
  amount: number;
  category_id: string | null;
  entry_date: string;
  payment_method: PaymentMethod | null;
  status: EntryStatus;
  appointment_id: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  appointment: { service_name: string | null; client_name: string | null; starts_at: string } | null;
}
export interface LinkableAppointment {
  id: string; starts_at: string; service_name: string | null; client_name: string | null; price_cents: number; status: string;
}

export const financeKeys = { all: (shopId: string) => ["finance", shopId] as const };

export const categoriesQuery = (shopId: string) =>
  queryOptions({
    queryKey: [...financeKeys.all(shopId), "categories"],
    queryFn: async (): Promise<FinanceCategory[]> => {
      const { data, error } = await supabase
        .from("financial_categories").select("id, name, type, active")
        .eq("barbershop_id", shopId).order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

export const entriesQuery = (shopId: string, p: Period) =>
  queryOptions({
    queryKey: [...financeKeys.all(shopId), "entries", p.from, p.to],
    queryFn: async (): Promise<FinanceEntry[]> => {
      let q = supabase
        .from("financial_entries")
        .select("id, type, description, amount, category_id, entry_date, payment_method, status, appointment_id, notes, created_by, created_at, appointment:appointments(service_name, client_name, starts_at)")
        .eq("barbershop_id", shopId)
        .order("entry_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(2000);
      if (p.from) q = q.gte("entry_date", p.from);
      if (p.to) q = q.lte("entry_date", p.to);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []).map((e) => ({ ...e, amount: Number(e.amount) })) as FinanceEntry[];
    },
  });

/** Recent appointments that can receive an income, minus the ones already linked to an active entry. */
export const linkableAppointmentsQuery = (shopId: string) =>
  queryOptions({
    queryKey: [...financeKeys.all(shopId), "linkable"],
    queryFn: async () => {
      const since = new Date(Date.now() - 120 * 86_400_000).toISOString();
      const [appts, linked] = await Promise.all([
        supabase.from("appointments")
          .select("id, starts_at, service_name, client_name, price_cents, status")
          .eq("barbershop_id", shopId).gte("starts_at", since)
          .not("status", "in", "(cancelled,no_show)")
          .order("starts_at", { ascending: false }).limit(300),
        supabase.from("financial_entries").select("appointment_id")
          .eq("barbershop_id", shopId).not("appointment_id", "is", null).neq("status", "cancelled"),
      ]);
      if (appts.error) throw appts.error;
      if (linked.error) throw linked.error;
      return { appointments: (appts.data ?? []) as LinkableAppointment[], linkedIds: (linked.data ?? []).map((r) => r.appointment_id as string) };
    },
  });

export interface EntryInput {
  type: EntryType;
  description: string;
  amount: number;
  category_id: string | null;
  entry_date: string;
  payment_method: PaymentMethod | null;
  status: Exclude<EntryStatus, "cancelled">;
  appointment_id: string | null;
  notes: string | null;
}

function friendly(error: { code?: string; message: string }): Error {
  if (error.code === "23505") return new Error("Este agendamento já tem uma receita registrada.");
  if (error.code === "42501" || /row-level security/i.test(error.message)) return new Error("Você não tem permissão para alterar o financeiro desta barbearia.");
  if (/Category type/.test(error.message)) return new Error("A categoria não corresponde ao tipo do lançamento.");
  return new Error(error.message);
}

export async function createEntry(shopId: string, input: EntryInput) {
  const { error } = await supabase.from("financial_entries").insert({ ...input, barbershop_id: shopId });
  if (error) throw friendly(error);
}

export async function updateEntry(id: string, input: EntryInput) {
  const { data, error } = await supabase.from("financial_entries").update(input).eq("id", id).neq("status", "cancelled").select("id");
  if (error) throw friendly(error);
  if (!data?.length) throw new Error("Este lançamento não pode mais ser editado.");
}

export async function cancelEntry(id: string) {
  const { data, error } = await supabase.from("financial_entries").update({ status: "cancelled" }).eq("id", id).select("id");
  if (error) throw friendly(error);
  if (!data?.length) throw new Error("Você não tem permissão para cancelar este lançamento.");
}

/* ---------------- Reports & commissions ---------------- */

export interface BarberRow { membership_id: string; name: string; completed: number; paid_count: number; revenue: number; commission: number; commission_pending: number; commission_paid: number }
export interface ServiceRow { service: string; completed: number; paid_count: number; revenue: number }
export interface ReportAppointment {
  id: string; starts_at: string; client: string | null; service: string | null; price: number; barber: string;
  payment: "none" | "pending" | "paid"; paid_amount: number | null; method: PaymentMethod | null; commission: number | null; commission_status: string | null;
}
export interface FinanceReport extends ReportTotals { by_barber: BarberRow[]; by_service: ServiceRow[]; appointments: ReportAppointment[] }

const num = (o: Record<string, unknown>) => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) out[k] = typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v;
  return out;
};

export const reportQuery = (shopId: string, p: Period | null) =>
  queryOptions({
    queryKey: [...financeKeys.all(shopId), "report", p ? p.from : "none", p ? p.to : "none"],
    enabled: !!p,
    queryFn: async (): Promise<FinanceReport> => {
      const { data, error } = await supabase.rpc("finance_report", { _shop: shopId, _from: p!.from as string, _to: p!.to as string });
      if (error) throw error;
      const r = data as unknown as FinanceReport;
      return { ...(num(r as never) as unknown as FinanceReport), by_barber: r.by_barber.map((b) => num(b as never) as unknown as BarberRow), by_service: r.by_service.map((b) => num(b as never) as unknown as ServiceRow), appointments: r.appointments.map((b) => num(b as never) as unknown as ReportAppointment) };
    },
  });

export interface MyReport {
  appointments_completed: number; services_value: number; commission_generated: number; commission_pending: number; commission_paid: number;
  commission_pending_all: number; received_in_period: number;
  by_service: { service: string; count: number; value: number }[];
  history: { id: string; starts_at: string; client: string | null; service: string | null; price: number; commission: number | null; commission_status: string | null; rule: string | null; paid_at: string | null }[];
}
export const myReportQuery = (shopId: string, p: Period) =>
  queryOptions({
    queryKey: ["my-finance", shopId, p.from, p.to],
    queryFn: async (): Promise<MyReport> => {
      const { data, error } = await supabase.rpc("my_finance_report", { _shop: shopId, _from: p.from as string, _to: p.to as string });
      if (error) throw error;
      const r = data as unknown as MyReport;
      return { ...(num(r as never) as unknown as MyReport), by_service: r.by_service.map((x) => num(x as never) as never), history: r.history.map((x) => num(x as never) as never) };
    },
  });

export interface CommissionRow {
  id: string; membership_id: string; appointment_id: string; status: "pending" | "paid" | "cancelled"; amount: number | null;
  service_price: number | null; base_amount: number | null; rule_kind: "percent" | "fixed" | null; rule_value: number | null; rule_scope: string | null;
  ref_date: string | null; paid_at: string | null; created_at: string;
  appointment: { service_name: string | null; client_name: string | null; starts_at: string } | null;
}
export const commissionsQuery = (shopId: string, p: Period) =>
  queryOptions({
    queryKey: [...financeKeys.all(shopId), "commissions", p.from, p.to],
    queryFn: async (): Promise<CommissionRow[]> => {
      let q = supabase.from("commissions")
        .select("id, membership_id, appointment_id, status, amount, service_price, base_amount, rule_kind, rule_value, rule_scope, ref_date, paid_at, created_at, appointment:appointments(service_name, client_name, starts_at)")
        .eq("barbershop_id", shopId).neq("status", "cancelled").order("ref_date", { ascending: false }).limit(2000);
      if (p.from) q = q.gte("ref_date", p.from);
      if (p.to) q = q.lte("ref_date", p.to);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []).map((c) => num(c as never) as unknown as CommissionRow);
    },
  });

export interface CommissionRule { id: string; membership_id: string | null; service_id: string | null; kind: "percent" | "fixed"; value: number }
export const rulesQuery = (shopId: string) =>
  queryOptions({
    queryKey: [...financeKeys.all(shopId), "rules"],
    queryFn: async (): Promise<CommissionRule[]> => {
      const { data, error } = await supabase.from("commission_rules").select("id, membership_id, service_id, kind, value").eq("barbershop_id", shopId);
      if (error) throw error;
      return (data ?? []).map((r) => ({ ...r, value: Number(r.value) }));
    },
  });
export const shopPeopleQuery = (shopId: string) =>
  queryOptions({
    queryKey: [...financeKeys.all(shopId), "people"],
    queryFn: async () => {
      const [team, services] = await Promise.all([
        supabase.rpc("shop_professionals", { _shop: shopId }),
        supabase.from("services").select("id, name, active").eq("barbershop_id", shopId).order("name"),
      ]);
      if (services.error) throw services.error;
      const members = team.error ? [] : ((team.data as unknown as { id: string; name: string; role: string }[]) ?? []);
      return { members, services: services.data ?? [] };
    },
  });

export async function saveRule(shopId: string, rule: Omit<CommissionRule, "id"> & { id?: string | undefined }) {
  const row = { barbershop_id: shopId, membership_id: rule.membership_id, service_id: rule.service_id, kind: rule.kind, value: rule.value };
  const { error } = rule.id
    ? await supabase.from("commission_rules").update(row).eq("id", rule.id)
    : await supabase.from("commission_rules").insert(row);
  if (error) throw new Error(error.code === "23505" ? "Já existe uma regra para essa combinação." : error.message);
}
export async function deleteRule(id: string) {
  const { error } = await supabase.from("commission_rules").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
export async function payCommissions(shopId: string, ids: string[], method: PaymentMethod, date: string) {
  const { error } = await supabase.rpc("pay_commissions", { _shop: shopId, _ids: ids, _method: method, _date: date });
  if (error) throw new Error(error.message);
}

export interface PaymentInfo { payment_status: "none" | "pending" | "paid"; method: PaymentMethod | null; amount: number | null; commission_status: string | null; commission_amount: number | null; commission_scope: string | null }
export const paymentInfoQuery = (appointmentId: string) =>
  queryOptions({
    queryKey: ["payment-info", appointmentId],
    queryFn: async (): Promise<PaymentInfo | null> => {
      const { data, error } = await supabase.rpc("appointment_payment_info", { _appointment: appointmentId });
      if (error) throw error;
      return data ? (num(data as never) as unknown as PaymentInfo) : null;
    },
  });
export async function registerPayment(appointmentId: string, method: PaymentMethod, amount: number) {
  const { error } = await supabase.rpc("staff_register_payment", { _appointment: appointmentId, _method: method, _amount: amount });
  if (error) throw new Error(error.message);
}
export async function reversePayment(appointmentId: string) {
  const { error } = await supabase.rpc("staff_reverse_payment", { _appointment: appointmentId });
  if (error) throw new Error(error.message);
}
