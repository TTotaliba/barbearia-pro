import { createFileRoute, redirect } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { shopAgendaContextQuery } from "@/features/booking/api";
import { FinancePanel } from "@/features/finance/components/finance-panel";

// UX gate only: RLS (`can_manage_finance`) is what keeps barbers without permission out.
export const Route = createFileRoute("/_authenticated/painel/$shopId/financeiro")({
  beforeLoad: ({ context, params }) => {
    if (!context.shopMember.canManageFinance) throw redirect({ to: "/painel/$shopId/agenda", params });
  },
  head: () => ({ meta: [{ title: "Financeiro — BarberPro" }, { name: "description", content: "Receitas, despesas, comissões e relatórios financeiros da sua barbearia no BarberPro." }, { property: "og:title", content: "Financeiro — BarberPro" }, { property: "og:description", content: "Acompanhe os resultados e movimentações da sua barbearia." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(shopAgendaContextQuery(params.shopId)),
  component: FinancePage,
});

function FinancePage() {
  const { shopId } = Route.useParams();
  const { shopMember } = Route.useRouteContext();
  const { data: ctx } = useSuspenseQuery(shopAgendaContextQuery(shopId));
  return (
    <div className="finance-workspace space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">{shopMember.barbershop.name}</p>
        <h1 className="mt-2 text-3xl font-semibold">Financeiro</h1>
      </div>
      <FinancePanel shopId={shopId} timezone={ctx.timezone} readOnly={false} canManageCommissions={shopMember.role === "owner"} />
    </div>
  );
}
