import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { reportQuery } from "../api";
import { derive, money, pctChange, previousPeriod, type Period, type PeriodMode } from "../model";

export function Stat({ label, value, hint, delta, invert, format = "money", tone }: {
  label: string; value: number; hint?: string | undefined; delta?: number | null; invert?: boolean; format?: "money" | "int"; tone?: "neg" | "pos" | undefined;
}) {
  const good = delta == null ? null : invert ? delta < 0 : delta > 0;
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-soft" data-kpi={label}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-2xl font-semibold tabular-nums", tone === "neg" && "text-destructive")}>{format === "money" ? money(value) : value}</p>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {delta != null && <span className={cn("font-medium", good ? "text-success" : "text-destructive")}>{delta > 0 ? "+" : ""}{delta}%</span>}
        {hint && <span>{hint}</span>}
      </div>
    </div>
  );
}

export function FinanceOverview({ shopId, mode, anchor, period }: { shopId: string; mode: PeriodMode; anchor: string; period: Period }) {
  const prevP = previousPeriod(mode, anchor, period);
  const cur = useQuery(reportQuery(shopId, period));
  const prev = useQuery(reportQuery(shopId, prevP));
  if (cur.isLoading) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (!cur.data) return <p className="text-sm text-destructive">Não foi possível carregar os indicadores.</p>;
  const r = cur.data, d = derive(r);
  const p = prev.data, pd = p ? derive(p) : null;
  const ch = (a: number, b?: number) => (p && b !== undefined ? pctChange(a, b) : null);
  const vs = p ? "vs. período anterior" : undefined;

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Resultado</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Faturamento recebido" value={r.income_paid} delta={ch(r.income_paid, p?.income_paid)} hint={vs} />
          <Stat label="Despesas pagas" value={r.expense_paid} delta={ch(r.expense_paid, p?.expense_paid)} invert hint="Inclui repasses de comissão" />
          <Stat label="Lucro estimado" value={d.estimatedProfit} tone={d.estimatedProfit < 0 ? "neg" : undefined} delta={ch(d.estimatedProfit, pd?.estimatedProfit)} hint="Resultado − comissões a pagar" />
          <Stat label="Resultado financeiro" value={d.result} tone={d.result < 0 ? "neg" : undefined} hint="Recebido − pago no período" />
        </div>
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Caixa e pendências</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Saldo de caixa" value={r.cash_balance} tone={r.cash_balance < 0 ? "neg" : undefined} hint="Acumulado até o fim do período" />
          <Stat label="Receitas pendentes" value={r.income_pending} hint="Ainda não recebidas" />
          <Stat label="Despesas pendentes" value={r.expense_pending} hint="Ainda não pagas" />
          <Stat label="Comissões a pagar" value={r.commission_pending_all} hint="Total em aberto, todos os períodos" />
        </div>
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Atendimentos e comissões</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Atendimentos concluídos" value={r.appointments_completed} format="int" delta={ch(r.appointments_completed, p?.appointments_completed)} hint={`${r.appointments_paid} pago(s)`} />
          <Stat label="Ticket médio" value={d.averageTicket} delta={ch(d.averageTicket, pd?.averageTicket)} hint="Por atendimento pago" />
          <Stat label="Comissões geradas" value={r.commission_generated} hint={`Pendentes ${money(r.commission_pending)}`} />
          <Stat label="Comissões pagas" value={r.commission_paid} hint="Das geradas no período" />
        </div>
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Table title="Faturamento por barbeiro" head={["Profissional", "Atend.", "Recebido", "Comissão"]}
          rows={r.by_barber.map((b) => [b.name, String(b.completed), money(b.revenue), money(b.commission)])} />
        <Table title="Faturamento por serviço" head={["Serviço", "Realizados", "Recebido"]}
          rows={r.by_service.map((s) => [s.service, String(s.completed), money(s.revenue)])} />
      </div>
    </div>
  );
}

export function Table({ title, head, rows, empty = "Sem dados no período." }: { title: string; head: string[]; rows: string[][]; empty?: string }) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <h3 className="border-b border-border px-4 py-3 font-semibold">{title}</h3>
      {rows.length === 0 ? <p className="p-4 text-sm text-muted-foreground">{empty}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">{head.map((h, i) => <th key={h} className={cn("px-4 py-2 font-medium", i > 0 && "text-right")}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-border">{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={cn("px-4 py-2", j > 0 && "text-right tabular-nums")}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
