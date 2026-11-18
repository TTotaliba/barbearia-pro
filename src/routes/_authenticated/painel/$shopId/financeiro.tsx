import { createFileRoute, redirect } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { shopAgendaContextQuery } from "@/features/booking/api";
import { FinancePanel } from "@/features/finance/components/finance-panel";

// UX gate only: RLS (`can_manage_finance`) is what keeps barbers without permission out.
export const Route = createFileRoute("/_authenticated/painel/$shopId/financeiro")({
  beforeLoad: ({ context, params }) => {
    if (!context.shopMember.canManageFinance) throw redirect({ to: "/painel/$shopId/agenda", params });
  },
  head: () => ({ meta: [{ title: "Financeiro — BarberPro" }, { name: "robots", content: "noindex" }] }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(shopAgendaContextQuery(params.shopId)),
  component: FinancePage,
});

function FinancePage() {
  const { shopId } = Route.useParams();
  const { shopMember } = Route.useRouteContext();
  const { data: ctx } = useSuspenseQuery(shopAgendaContextQuery(shopId));
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm uppercase tracking-widest text-muted-foreground">{shopMember.barbershop.name}</p>
        <h1 className="mt-1 text-4xl font-semibold">Financeiro</h1>
        <p className="mt-1 text-sm text-muted-foreground">Receitas e despesas da barbearia. Pagamentos são registrados manualmente, sempre presenciais.</p>
      </div>
      <FinancePanel shopId={shopId} timezone={ctx.timezone} readOnly={false} />
    </div>
  );
}
