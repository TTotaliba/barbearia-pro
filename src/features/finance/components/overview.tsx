import { useQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, ChevronDown, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDateKey } from "@/features/booking/model";
import { entriesQuery, reportQuery } from "../api";
import { derive, money, pctChange, previousPeriod, STATUS_LABEL, type Period, type PeriodMode } from "../model";
import { FinancialTrend, RevenueBreakdown } from "./charts";

export function Stat({ label, value, hint, delta, invert, format = "money", tone }: {
  label: string; value: number; hint?: string | undefined; delta?: number | null; invert?: boolean; format?: "money" | "int"; tone?: "neg" | "pos" | undefined;
}) {
  const good = delta == null ? null : invert ? delta < 0 : delta > 0;
  return (
    <div className="min-w-0 rounded-lg border border-border bg-card p-5" data-kpi={label}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={cn("mt-2 break-words font-display text-3xl font-light tabular-nums", tone === "neg" && "text-destructive")}>{format === "money" ? money(value) : value}</p>
      <div className="mt-2 flex min-h-4 flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {delta != null && <span className={cn("font-medium", good ? "text-success" : "text-destructive")}>{delta > 0 ? "+" : ""}{delta}%</span>}
        {hint && <span>{hint}</span>}
      </div>
    </div>
  );
}

export function DetailSection({ title, children, open = false }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details className="finance-details border-t border-border" open={open || undefined}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-5 text-sm font-semibold">{title}<ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform" /></summary>
      <div className="pb-6">{children}</div>
    </details>
  );
}

export function FinanceOverview({ shopId, mode, anchor, period, onEntries }: { shopId: string; mode: PeriodMode; anchor: string; period: Period; onEntries: () => void }) {
  const prevP = previousPeriod(mode, anchor, period);
  const cur = useQuery(reportQuery(shopId, period));
  const prev = useQuery(reportQuery(shopId, prevP));
  const entries = useQuery(entriesQuery(shopId, period));
  if (cur.isLoading) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (!cur.data) return <p className="text-sm text-destructive">Não foi possível carregar os indicadores.</p>;
  const r = cur.data, d = derive(r);
  const p = prev.data, pd = p ? derive(p) : null;
  const ch = (a: number, b?: number) => (p && b !== undefined ? pctChange(a, b) : null);
  const vs = p ? "vs. período anterior" : undefined;
  return (
    <div className="space-y-3">
      <div className="finance-primary-stats grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Faturamento recebido" value={r.income_paid} delta={ch(r.income_paid, p?.income_paid)} hint={vs} />
        <Stat label="Despesas pagas" value={r.expense_paid} delta={ch(r.expense_paid, p?.expense_paid)} invert hint="Inclui repasses de comissão" />
        <Stat label="Lucro estimado" value={d.estimatedProfit} tone={d.estimatedProfit < 0 ? "neg" : undefined} delta={ch(d.estimatedProfit, pd?.estimatedProfit)} hint="Resultado − comissões a pagar" />
        <Stat label="Valores pendentes" value={r.income_pending + r.expense_pending} hint={`A receber ${money(r.income_pending)} · A pagar ${money(r.expense_pending)}`} />
      </div>
      <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <FinancialTrend entries={entries.data ?? []} loading={entries.isLoading} failed={entries.isError} />
        <section className="min-w-0 space-y-4 rounded-lg border border-border bg-card p-5" aria-label="Movimentações recentes">
          <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-semibold">Movimentações recentes</h2><Button variant="ghost" size="icon" aria-label="Ver todos os lançamentos" title="Ver todos os lançamentos" onClick={onEntries}><ArrowRight /></Button></div>
          {entries.isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : entries.isError ? <p className="text-sm text-destructive">Não foi possível carregar as movimentações.</p> : !entries.data?.length ? <p className="py-8 text-sm text-muted-foreground">Nenhum lançamento no período.</p> : <ul className="divide-y divide-border">
            {entries.data.slice(0, 5).map((e) => <li key={e.id} className="flex items-start gap-3 py-3">
              <span className={cn("mt-1", e.type === "income" ? "text-finance-income" : "text-finance-expense")}>{e.type === "income" ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownLeft className="h-4 w-4" />}</span>
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{e.description}</p><p className="mt-1 text-xs text-muted-foreground">{formatDateKey(e.entry_date, { day: "2-digit", month: "2-digit" })} · {STATUS_LABEL[e.status]}</p></div>
              <span className={cn("shrink-0 text-sm font-semibold tabular-nums", e.status === "cancelled" && "text-muted-foreground line-through")}>{e.type === "expense" ? "− " : "+ "}{money(e.amount)}</span>
            </li>)}
          </ul>}
        </section>
      </div>
      <RevenueBreakdown report={r} />
      <DetailSection title="Caixa, atendimentos e outros indicadores">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Resultado financeiro" value={d.result} tone={d.result < 0 ? "neg" : undefined} hint="Recebido − pago no período" />
          <Stat label="Saldo de caixa" value={r.cash_balance} tone={r.cash_balance < 0 ? "neg" : undefined} hint="Acumulado até o fim do período" />
          <Stat label="Receitas pendentes" value={r.income_pending} hint="Ainda não recebidas" />
          <Stat label="Despesas pendentes" value={r.expense_pending} hint="Ainda não pagas" />
          <Stat label="Atendimentos concluídos" value={r.appointments_completed} format="int" delta={ch(r.appointments_completed, p?.appointments_completed)} hint={`${r.appointments_paid} pago(s)`} />
          <Stat label="Ticket médio" value={d.averageTicket} delta={ch(d.averageTicket, pd?.averageTicket)} hint="Por atendimento pago" />
          <Stat label="Comissões geradas" value={r.commission_generated} hint={`Pendentes ${money(r.commission_pending)}`} />
          <Stat label="Comissões pagas" value={r.commission_paid} hint="Das geradas no período" />
          <Stat label="Comissões a pagar" value={r.commission_pending_all} hint="Total em aberto, todos os períodos" />
        </div>
      </DetailSection>
      <DetailSection title="Tabelas por profissional e serviço">
        <div className="grid min-w-0 gap-8 lg:grid-cols-2">
          <Table title="Faturamento por barbeiro" head={["Profissional", "Atend.", "Recebido", "Comissão"]} rows={r.by_barber.map((b) => [b.name, String(b.completed), money(b.revenue), money(b.commission)])} />
          <Table title="Faturamento por serviço" head={["Serviço", "Realizados", "Recebido"]} rows={r.by_service.map((s) => [s.service, String(s.completed), money(s.revenue)])} />
        </div>
      </DetailSection>
    </div>
  );
}

export function Table({ title, head, rows, empty = "Sem dados no período." }: { title: string; head: string[]; rows: string[][]; empty?: string }) {
  return (
    <section className="min-w-0">
      <h3 className="py-3 text-sm font-semibold">{title}</h3>
      {rows.length === 0 ? <p className="py-4 text-sm text-muted-foreground">{empty}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-muted/40"><tr className="text-left text-xs text-muted-foreground">{head.map((h, i) => <th key={h} className={cn("whitespace-nowrap px-3 py-3 font-medium", i > 0 && "text-right")}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-border">{rows.map((r, i) => <tr key={i} className="hover:bg-muted/30">{r.map((c, j) => <td key={j} className={cn("px-3 py-3", j > 0 && "text-right tabular-nums")}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
