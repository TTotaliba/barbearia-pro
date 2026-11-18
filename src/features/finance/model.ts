import type { Database } from "@/integrations/supabase/types";
import { addDaysKey, formatDateKey, weekdayOfKey } from "@/features/booking/model";

export type EntryType = Database["public"]["Enums"]["finance_entry_type"];
export type EntryStatus = Database["public"]["Enums"]["finance_entry_status"];
export type PaymentMethod = Database["public"]["Enums"]["payment_method"];

export const TYPE_LABEL: Record<EntryType, string> = { income: "Receita", expense: "Despesa" };
export const STATUS_LABEL: Record<EntryStatus, string> = { pending: "Pendente", paid: "Pago", cancelled: "Cancelado" };
export const METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Dinheiro", pix: "Pix", credit_card: "Cartão de crédito", debit_card: "Cartão de débito", other: "Outro",
};

export type PeriodMode = "day" | "week" | "month" | "year" | "custom" | "all";
export interface Period { from: string | null; to: string | null }

/** Date range (inclusive keys) for a filter mode around an anchor date. Weeks start on Monday. */
export function periodRange(mode: PeriodMode, anchor: string, custom?: Period): Period {
  if (mode === "all") return { from: null, to: null };
  if (mode === "day") return { from: anchor, to: anchor };
  if (mode === "week") {
    const offset = (weekdayOfKey(anchor) + 6) % 7;
    const from = addDaysKey(anchor, -offset);
    return { from, to: addDaysKey(from, 6) };
  }
  if (mode === "month") {
    const [y, m] = anchor.split("-").map(Number) as [number, number];
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const mm = String(m).padStart(2, "0");
    return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(last).padStart(2, "0")}` };
  }
  if (mode === "year") return { from: `${anchor.slice(0, 4)}-01-01`, to: `${anchor.slice(0, 4)}-12-31` };
  const from = custom?.from || null;
  const to = custom?.to || null;
  if (from && to && from > to) return { from: to, to: from };
  return { from, to };
}

/** Moves the anchor one period back/forward. */
export function shiftAnchor(mode: PeriodMode, anchor: string, dir: 1 | -1): string {
  if (mode === "day") return addDaysKey(anchor, dir);
  if (mode === "week") return addDaysKey(anchor, 7 * dir);
  if (mode === "month") {
    const [y, m] = anchor.split("-").map(Number) as [number, number];
    const d = new Date(Date.UTC(y, m - 1 + dir, 1));
    return d.toISOString().slice(0, 10);
  }
  if (mode === "year") return `${Number(anchor.slice(0, 4)) + dir}-01-01`;
  return anchor;
}

const dayNum = (k: string) => Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)) / 86_400_000;

/** The equivalent previous period, for comparisons. Null when the range is open. */
export function previousPeriod(mode: PeriodMode, anchor: string, p: Period): Period | null {
  if (!p.from || !p.to) return null;
  if (mode === "day" || mode === "week" || mode === "month" || mode === "year") return periodRange(mode, shiftAnchor(mode, anchor, -1));
  const len = dayNum(p.to) - dayNum(p.from) + 1;
  return { from: addDaysKey(p.from, -len), to: addDaysKey(p.from, -1) };
}

/** % change vs previous; null when there is no base to compare. */
export function pctChange(cur: number, prev: number): number | null {
  if (!prev) return null;
  return Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10;
}

export interface ReportTotals {
  income_paid: number; income_pending: number; expense_paid: number; expense_pending: number;
  commission_generated: number; commission_pending: number; commission_paid: number; commission_pending_all: number;
  cash_balance: number; appointments_completed: number; appointments_paid: number; appointments_paid_amount: number;
}

/**
 * Accounting rules: revenue counted once when received; commission payouts are already expenses,
 * so only still-pending commissions are deducted for the estimated profit (never twice).
 */
export function derive(t: ReportTotals) {
  const n = (v: number | string) => Math.round(Number(v) * 100);
  const result = n(t.income_paid) - n(t.expense_paid);
  return {
    result: result / 100,
    estimatedProfit: (result - n(t.commission_pending)) / 100,
    averageTicket: t.appointments_paid ? Math.round(n(t.appointments_paid_amount) / t.appointments_paid) / 100 : 0,
  };
}

export function periodLabel(mode: PeriodMode, p: Period): string {
  if (mode === "all") return "Todo o histórico";
  if (!p.from && !p.to) return "Todo o histórico";
  if (mode === "day" && p.from) return formatDateKey(p.from);
  if (mode === "month" && p.from) return formatDateKey(p.from, { month: "long", year: "numeric" });
  if (mode === "year" && p.from) return p.from.slice(0, 4);
  const f = (k: string | null) => (k ? formatDateKey(k, { day: "2-digit", month: "short", year: "numeric" }) : "…");
  return `${f(p.from)} – ${f(p.to)}`;
}

export interface SummaryEntry { type: EntryType; status: EntryStatus; amount: number | string }
export interface Summary { income: number; expense: number; balance: number; pendingIncome: number; pendingExpense: number }

const toCents = (v: number | string) => Math.round(Number(v) * 100);

/** Paid entries drive income/expense/balance; pending is reported apart; cancelled is ignored. Computed in cents to avoid float drift. */
export function summarize(entries: SummaryEntry[]): Summary {
  let inc = 0, exp = 0, pInc = 0, pExp = 0;
  for (const e of entries) {
    const c = toCents(e.amount);
    if (e.status === "paid") e.type === "income" ? (inc += c) : (exp += c);
    else if (e.status === "pending") e.type === "income" ? (pInc += c) : (pExp += c);
  }
  return { income: inc / 100, expense: exp / 100, balance: (inc - exp) / 100, pendingIncome: pInc / 100, pendingExpense: pExp / 100 };
}

/** Parses "1.234,56", "45,9" or "45.90" into a positive amount with 2 decimals; null when invalid. */
export function parseAmount(input: string): number | null {
  let s = input.trim().replace(/[R$\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Math.round(Number(s) * 100) / 100;
  return n > 0 && n < 10_000_000_000 ? n : null;
}

export const money = (v: number | string) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const amountInput = (v: number | string) => Number(v).toFixed(2).replace(".", ",");
