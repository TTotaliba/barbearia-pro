import { useState } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Button } from "@/components/ui/button";
import { formatDateKey } from "@/features/booking/model";
import { cn } from "@/lib/utils";
import type { FinanceEntry, FinanceReport } from "../api";
import { entrySeries } from "../chart-data";
import { money } from "../model";

const config = {
  income: { label: "Recebido", color: "var(--finance-income)" },
  expense: { label: "Despesas", color: "var(--finance-expense)" },
};

export function FinancialTrend({ entries, loading, failed }: { entries: FinanceEntry[]; loading: boolean; failed: boolean }) {
  const [visible, setVisible] = useState({ income: true, expense: true });
  const data = entrySeries(entries);
  return (
    <section className="min-w-0 space-y-5 rounded-lg border border-border bg-card p-5" aria-label="Evolução financeira">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Evolução financeira</h2>
        <div className="flex gap-1">
          {([['income', 'Recebido'], ['expense', 'Despesas']] as const).map(([key, label]) => (
            <Button key={key} variant="ghost" size="sm" aria-pressed={visible[key]} onClick={() => setVisible((v) => ({ ...v, [key]: !v[key] }))} className={cn("gap-2 text-xs", !visible[key] && "opacity-40")}>
              <span className={cn("h-2 w-2 rounded-full", key === "income" ? "bg-finance-income" : "bg-finance-expense")} />{label}
            </Button>
          ))}
        </div>
      </div>
      {loading || failed || !data.length ? (
        <div className="flex h-72 items-center justify-center border-b border-border text-sm text-muted-foreground">{loading ? "Carregando movimentações…" : failed ? "Não foi possível carregar as movimentações." : "Sem movimentações pagas no período."}</div>
      ) : (
        <ChartContainer config={config} className="h-72 w-full aspect-auto">
          <AreaChart data={data} accessibilityLayer margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
            <defs><linearGradient id="finance-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--color-income)" stopOpacity={0.35} /><stop offset="100%" stopColor="var(--color-income)" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
            <XAxis dataKey="date" axisLine={false} tickLine={false} minTickGap={35} tickMargin={12} tickFormatter={(v: string) => formatDateKey(v, { day: "2-digit", month: "2-digit" })} />
            <YAxis axisLine={false} tickLine={false} width={58} tickFormatter={(v: number) => new Intl.NumberFormat("pt-BR", { notation: "compact" }).format(v)} />
            <ChartTooltip content={<ChartTooltipContent labelFormatter={(v) => formatDateKey(String(v), { day: "2-digit", month: "long" })} formatter={(value, name) => <div className="flex w-full justify-between gap-5"><span>{name === "income" ? "Recebido" : "Despesas"}</span><b>{money(Number(value))}</b></div>} />} />
            {visible.expense && <Area dataKey="expense" type="linear" stroke="var(--color-expense)" fill="var(--color-expense)" fillOpacity={0} strokeWidth={1.5} strokeDasharray="5 4" dot={{ r: 3 }} isAnimationActive={false} />}
            {visible.income && <Area dataKey="income" type="linear" stroke="var(--color-income)" fill="url(#finance-gold)" fillOpacity={1} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />}
          </AreaChart>
        </ChartContainer>
      )}
    </section>
  );
}

function RankedBars({ title, items }: { title: string; items: { name: string; revenue: number }[] }) {
  const sorted = [...items].sort((a, b) => b.revenue - a.revenue);
  const max = Math.max(...sorted.map((i) => i.revenue), 1);
  return (
    <section className="min-w-0 rounded-lg border border-border bg-card p-5" aria-label={title}>
      <h2 className="text-lg font-normal">{title}</h2>
      {!sorted.length ? <p className="py-8 text-sm text-muted-foreground">Sem atendimentos no período.</p> : (
        <ul className="mt-5 space-y-4">
          {sorted.map((item, i) => (
            <li key={`${item.name}-${i}`}>
              <div className="flex justify-between gap-4 text-sm"><span className="min-w-0 break-words">{item.name}</span><span className="shrink-0 tabular-nums">{money(item.revenue)}</span></div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-finance-income" style={{ width: `${Math.max(0, (item.revenue / max) * 100)}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function RevenueBreakdown({ report }: { report: FinanceReport }) {
  return (
    <div className="grid min-w-0 gap-3 lg:grid-cols-2">
      <RankedBars title="Faturamento por barbeiro" items={report.by_barber.map((b) => ({ name: b.name, revenue: b.revenue }))} />
      <RankedBars title="Faturamento por serviço" items={report.by_service.map((s) => ({ name: s.service, revenue: s.revenue }))} />
    </div>
  );
}
