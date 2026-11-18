import { queryOptions } from "@tanstack/react-query";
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
