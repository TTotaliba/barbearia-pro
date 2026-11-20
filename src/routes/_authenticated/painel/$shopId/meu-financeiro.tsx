import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDateKey, todayKey, zonedParts } from "@/features/booking/model";
import { shopAgendaContextQuery } from "@/features/booking/api";
import { myReportQuery } from "@/features/finance/api";
import { Stat, Table } from "@/features/finance/components/overview";
import { money, periodLabel, periodRange, shiftAnchor, type PeriodMode } from "@/features/finance/model";

// Each professional sees only their own numbers; `my_finance_report` scopes by the caller's membership.
export const Route = createFileRoute("/_authenticated/painel/$shopId/meu-financeiro")({
  head: () => ({ meta: [{ title: "Meus ganhos — BarberPro" }, { name: "robots", content: "noindex" }] }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(shopAgendaContextQuery(params.shopId)),
  component: MyFinance,
});

const MODES: [PeriodMode, string][] = [["day", "Dia"], ["week", "Semana"], ["month", "Mês"], ["year", "Ano"], ["all", "Tudo"]];

function MyFinance() {
  const { shopId } = Route.useParams();
  const { shopMember } = Route.useRouteContext();
  const ctx = useQuery(shopAgendaContextQuery(shopId));
  const tz = ctx.data?.timezone ?? "America/Sao_Paulo";
  const [mode, setMode] = useState<PeriodMode>("month");
  const [anchor, setAnchor] = useState(todayKey(tz));
  const period = periodRange(mode, anchor);
  const q = useQuery(myReportQuery(shopId, period));
  const r = q.data;
  const label = periodLabel(mode, period);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm uppercase tracking-widest text-muted-foreground">{shopMember.barbershop.name}</p>
        <h1 className="mt-1 text-4xl font-semibold">Meus ganhos</h1>
        <p className="mt-1 text-sm text-muted-foreground">Suas comissões e atendimentos. Só você vê estes números.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3 shadow-soft">
        <div className="inline-flex rounded-lg border border-border bg-muted p-1" role="tablist">
          {MODES.map(([v, l]) => (
            <button key={v} role="tab" aria-selected={mode === v} onClick={() => setMode(v)} className={cn("rounded-md px-3 py-1.5 text-sm", mode === v ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}>{l}</button>
          ))}
        </div>
        {mode !== "all" && (
          <div className="flex items-center gap-1">
            <Button size="icon" variant="ghost" aria-label="Período anterior" onClick={() => setAnchor(shiftAnchor(mode, anchor, -1))}><ChevronLeft className="h-4 w-4" /></Button>
            <span className="min-w-36 text-center text-sm font-medium">{label.charAt(0).toUpperCase() + label.slice(1)}</span>
            <Button size="icon" variant="ghost" aria-label="Próximo período" onClick={() => setAnchor(shiftAnchor(mode, anchor, 1))}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        )}
      </div>
      {q.isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : !r ? <p className="text-sm text-destructive">Não foi possível carregar seus dados.</p> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Comissões geradas" value={r.commission_generated} hint="No período" />
            <Stat label="A receber" value={r.commission_pending_all} hint="Total pendente de repasse" />
            <Stat label="Recebido no período" value={r.received_in_period} hint="Repasses feitos pelo dono" />
            <Stat label="Atendimentos" value={r.appointments_completed} format="int" hint={`Valor em serviços ${money(r.services_value)}`} />
          </div>
          <Table title="Desempenho por serviço" head={["Serviço", "Atendimentos", "Valor"]} rows={r.by_service.map((s) => [s.service, String(s.count), money(s.value)])} />
          <Table title="Histórico de atendimentos" head={["Data", "Cliente", "Serviço", "Preço", "Comissão"]} empty="Nenhum atendimento concluído no período."
            rows={r.history.map((h) => {
              const p = zonedParts(h.starts_at, tz);
              return [`${formatDateKey(p.dateKey, { day: "2-digit", month: "2-digit" })} ${p.time}`, h.client ?? "—", h.service ?? "—", money(h.price),
                h.commission != null ? `${money(h.commission)} · ${h.commission_status === "paid" ? "recebida" : "a receber"}` : "Aguardando pagamento"];
            })} />
        </>
      )}
    </div>
  );
}
