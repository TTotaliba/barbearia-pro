import type { FinanceEntry } from "./api";

/** Presentation-only series: the authoritative KPI totals remain in finance_report. */
export function entrySeries(entries: Pick<FinanceEntry, "entry_date" | "type" | "status" | "amount">[]) {
  const days = new Map<string, { date: string; income: number; expense: number }>();
  for (const entry of entries) {
    if (entry.status !== "paid") continue;
    const day = days.get(entry.entry_date) ?? { date: entry.entry_date, income: 0, expense: 0 };
    day[entry.type] = Math.round((day[entry.type] + Number(entry.amount)) * 100) / 100;
    days.set(entry.entry_date, day);
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}