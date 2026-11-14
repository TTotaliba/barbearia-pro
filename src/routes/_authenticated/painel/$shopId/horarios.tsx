import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Suspense } from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { shopAgendaContextQuery } from "@/features/booking/api";
import { AvailabilityEditor } from "@/features/booking/components/availability-editor";

export const Route = createFileRoute("/_authenticated/painel/$shopId/horarios")({
  validateSearch: (s: Record<string, unknown>): { profissional?: string | undefined } => ({
    profissional: typeof s["profissional"] === "string" ? s["profissional"] : undefined,
  }),
  head: () => ({ meta: [{ title: "Horários de atendimento — BarberPro" }, { name: "robots", content: "noindex" }] }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(shopAgendaContextQuery(params.shopId)),
  component: HoursPage,
});

function HoursPage() {
  const { shopId } = Route.useParams();
  const { profissional } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { shopMember, isOwner } = Route.useRouteContext();
  const { data: ctx } = useSuspenseQuery(shopAgendaContextQuery(shopId));
  const options = isOwner ? ctx.professionals.filter((p) => p.active) : ctx.professionals.filter((p) => p.id === shopMember.membershipId);
  const current = options.find((p) => p.id === profissional) ?? options.find((p) => p.id === shopMember.membershipId) ?? options[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-widest text-muted-foreground">{shopMember.barbershop.name}</p>
          <h1 className="mt-1 text-4xl font-semibold">{isOwner ? "Horários da equipe" : "Meus horários"}</h1>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/painel/$shopId/agenda" params={{ shopId }}><CalendarDays className="h-4 w-4" /> Ver agenda</Link>
        </Button>
      </div>
      {isOwner && options.length > 1 && current && (
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground">Profissional</span>
          <Select value={current.id} onValueChange={(v) => navigate({ search: { profissional: v }, replace: true })}>
            <SelectTrigger className="w-64" aria-label="Profissional"><SelectValue /></SelectTrigger>
            <SelectContent>
              {options.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}{p.role === "owner" ? " (dono)" : ""}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}
      {current ? (
        <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando…</p>}>
          <AvailabilityEditor key={current.id} shopId={shopId} membershipId={current.id} tz={ctx.timezone} name={current.name} />
        </Suspense>
      ) : (
        <p className="text-sm text-muted-foreground">Nenhum profissional ativo.</p>
      )}
    </div>
  );
}
