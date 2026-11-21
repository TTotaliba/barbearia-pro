import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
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
  revenue: { label: "Faturamento", color: "var(--finance-income)" },
};

export function FinancialTrend({ entries, loading, failed }: { entries: FinanceEntry[]; loading: boolean; failed: boolean }) {
  const [visible, setVisible] = useState({ income: true, expense: true });
  const data = entrySeries(entries);
  return (
    <section className="min-w-0 space-y-5" aria-label="Evolução financeira">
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
        <div className="flex h-64 items-center justify-center border-b border-border text-sm text-muted-foreground">{loading ? "Carregando movimentações…" : failed ? "Não foi possível carregar as movimentações." : "Sem movimentações pagas no período."}</div>
      ) : (
        <ChartContainer config={config} className="h-64 w-full aspect-auto">
          <AreaChart data={data} accessibilityLayer margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
            <XAxis dataKey="date" axisLine={false} tickLine={false} minTickGap={35} tickMargin={12} tickFormatter={(v: string) => formatDateKey(v, { day: "2-digit", month: "2-digit" })} />
            <YAxis axisLine={false} tickLine={false} width={58} tickFormatter={(v: number) => new Intl.NumberFormat("pt-BR", { notation: "compact" }).format(v)} />
            <ChartTooltip content={<ChartTooltipContent labelFormatter={(v) => formatDateKey(String(v), { day: "2-digit", month: "long" })} formatter={(value, name) => <div className="flex w-full justify-between gap-5"><span>{name === "income" ? "Recebido" : "Despesas"}</span><b>{money(Number(value))}</b></div>} />} />
            {visible.expense && <Area dataKey="expense" type="monotone" stroke="var(--color-expense)" fill="var(--color-expense)" fillOpacity={0.06} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />}
            {visible.income && <Area dataKey="income" type="monotone" stroke="var(--color-income)" fill="var(--color-income)" fillOpacity={0.1} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />}
          </AreaChart>
        </ChartContainer>
      )}
    </section>
  );
}

export function RevenueBreakdown({ report }: { report: FinanceReport }) {
  const [view, setView] = useState<"barber" | "service">("barber");
  const data = (view === "barber" ? report.by_barber.map((b) => ({ name: b.name, revenue: b.revenue })) : report.by_service.map((s) => ({ name: s.service, revenue: s.revenue }))).sort((a, b) => b.revenue - a.revenue);
  return (
    <section className="min-w-0 space-y-5" aria-label="Distribuição do faturamento">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Distribuição do faturamento</h2>
        <div className="flex rounded-md bg-muted p-1">
          <Button size="sm" variant="ghost" aria-pressed={view === "barber"} onClick={() => setView("barber")} className={cn(view === "barber" && "bg-card")}>Profissionais</Button>
          <Button size="sm" variant="ghost" aria-pressed={view === "service"} onClick={() => setView("service")} className={cn(view === "service" && "bg-card")}>Serviços</Button>
        </div>
      </div>
      {!data.length ? <p className="py-8 text-sm text-muted-foreground">Sem atendimentos no período.</p> : (
        <ChartContainer config={config} className="h-64 w-full aspect-auto">
          <BarChart data={data} accessibilityLayer margin={{ left: 0, right: 8, top: 8, bottom: 8 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
            <XAxis dataKey="name" axisLine={false} tickLine={false} tickFormatter={(v: string) => v.length > 16 ? v.slice(0, 15) + "…" : v} minTickGap={16} />
            <YAxis width={58} axisLine={false} tickLine={false} tickFormatter={(v: number) => new Intl.NumberFormat("pt-BR", { notation: "compact" }).format(v)} />
            <ChartTooltip content={<ChartTooltipContent formatter={(value) => <b>{money(Number(value))}</b>} />} />
            <Bar dataKey="revenue" fill="var(--color-revenue)" radius={[4, 4, 0, 0]} maxBarSize={48} isAnimationActive={false} />
          </BarChart>
        </ChartContainer>
      )}
    </section>
  );
}