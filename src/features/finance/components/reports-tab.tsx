import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatDateKey, zonedParts } from "@/features/booking/model";
import { entriesQuery, reportQuery, type FinanceReport } from "../api";
import { derive, METHOD_LABEL, money, type Period } from "../model";
import { exportExcel, exportPdf, type Sheet } from "./export";
import { DetailSection, Table } from "./overview";

import { FinancialTrend, RevenueBreakdown } from "./charts";

const PAY: Record<string, string> = { none: "Não registrado", pending: "Pendente", paid: "Pago" };
const COM: Record<string, string> = { pending: "A pagar", paid: "Paga" };

export function buildSheets(r: FinanceReport, tz: string): Sheet[] {
  const d = derive(r);
  return [
    { name: "Resumo", head: ["Indicador", "Valor"], rows: [
      ["Faturamento recebido", money(r.income_paid)], ["Receitas pendentes", money(r.income_pending)],
      ["Despesas pagas", money(r.expense_paid)], ["Despesas pendentes", money(r.expense_pending)],
      ["Resultado financeiro", money(d.result)], ["Comissões a pagar (do período)", money(r.commission_pending)],
      ["Lucro estimado", money(d.estimatedProfit)], ["Saldo de caixa (acumulado)", money(r.cash_balance)],
      ["Comissões geradas", money(r.commission_generated)], ["Comissões pagas", money(r.commission_paid)],
      ["Atendimentos concluídos", r.appointments_completed], ["Atendimentos pagos", r.appointments_paid], ["Ticket médio", money(d.averageTicket)],
    ] },
    { name: "Comissões por profissional", head: ["Profissional", "Atendimentos", "Pagos", "Recebido", "Comissão", "A pagar", "Paga"],
      rows: r.by_barber.map((b) => [b.name, b.completed, b.paid_count, money(b.revenue), money(b.commission), money(b.commission_pending), money(b.commission_paid)]) },
    { name: "Serviços mais realizados", head: ["Serviço", "Realizados", "Pagos", "Recebido"],
      rows: r.by_service.map((s) => [s.service, s.completed, s.paid_count, money(s.revenue)]) },
    { name: "Histórico de atendimentos", head: ["Data", "Cliente", "Serviço", "Profissional", "Preço", "Pagamento", "Forma", "Comissão"],
      rows: r.appointments.map((a) => {
        const p = zonedParts(a.starts_at, tz);
        return [`${formatDateKey(p.dateKey, { day: "2-digit", month: "2-digit", year: "numeric" })} ${p.time}`, a.client ?? "—", a.service ?? "—", a.barber,
          money(a.price), PAY[a.payment] ?? a.payment, a.method ? METHOD_LABEL[a.method] : "—",
          a.commission != null ? `${money(a.commission)} (${COM[a.commission_status ?? ""] ?? "—"})` : "—"];
      }) },
  ];
}

export function ReportsTab({ shopId, period, label, timezone }: { shopId: string; period: Period; label: string; timezone: string }) {
  const q = useQuery(reportQuery(shopId, period));
  const entries = useQuery(entriesQuery(shopId, period));
  const [busy, setBusy] = useState<"pdf" | "xlsx" | null>(null);
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (!q.data) return <p className="text-sm text-destructive">Não foi possível carregar o relatório.</p>;
  const sheets = buildSheets(q.data, timezone);
  const file = `relatorio-financeiro-${period.from ?? "inicio"}-${period.to ?? "hoje"}`;
  async function run(kind: "pdf" | "xlsx") {
    setBusy(kind);
    try { kind === "pdf" ? await exportPdf(file, "Relatório financeiro — BarberPro", label, sheets) : await exportExcel(file, sheets); }
    catch { toast.error("Não foi possível gerar o arquivo."); }
    finally { setBusy(null); }
  }
  return (
    <div className="min-w-0 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Período: <span className="font-medium text-foreground">{label}</span></p>
        <div className="flex gap-2">
          <Button variant="outline" disabled={!!busy} onClick={() => run("pdf")}><FileText className="h-4 w-4" /> {busy === "pdf" ? "Gerando…" : "Exportar PDF"}</Button>
          <Button variant="outline" disabled={!!busy} onClick={() => run("xlsx")}><FileSpreadsheet className="h-4 w-4" /> {busy === "xlsx" ? "Gerando…" : "Exportar Excel"}</Button>
        </div>
      </div>
      <FinancialTrend entries={entries.data ?? []} loading={entries.isLoading} failed={entries.isError} />
      <RevenueBreakdown report={q.data} />
      <div>{sheets.map((s, i) => <DetailSection key={s.name} title={s.name} open={i === 0}><Table title={s.name} head={s.head} rows={s.rows.map((r) => r.map(String))} /></DetailSection>)}</div>
    </div>
  );
}
