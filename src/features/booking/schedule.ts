import type { WeekdayInput } from "./api";

/** Mirrors the database checks on weekly schedules; returns a pt-BR message or null. */
export function validateWeekday(d: Pick<WeekdayInput, "works" | "start" | "end" | "hasBreak" | "breakStart" | "breakEnd">): string | null {
  if (!d.works) return null;
  if (!d.start || !d.end) return "Informe início e encerramento.";
  if (d.end <= d.start) return "O encerramento deve ser depois do início.";
  if (d.hasBreak) {
    if (!d.breakStart || !d.breakEnd) return "Informe o início e o fim da pausa.";
    if (!(d.breakStart > d.start && d.breakEnd > d.breakStart && d.breakEnd < d.end)) return "A pausa deve ficar dentro do horário de trabalho.";
  }
  return null;
}
