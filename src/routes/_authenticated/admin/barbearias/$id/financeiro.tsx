import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Eye } from "lucide-react";
import { adminShopQuery } from "@/features/barbershops/api";
import { FinancePanel } from "@/features/finance/components/finance-panel";

// Superadmin: read-only view (RLS grants platform admins SELECT only on finance tables).
export const Route = createFileRoute("/_authenticated/admin/barbearias/$id/financeiro")({
  head: () => ({ meta: [{ title: "Consulta financeira — Superadmin BarberPro" }, { name: "description", content: "Consulta financeira da barbearia para o Superadmin do BarberPro, sem alterações nos registros." }, { property: "og:title", content: "Consulta financeira — Superadmin BarberPro" }, { property: "og:description", content: "Indicadores, histórico, comissões e relatórios em modo de consulta." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  loader: async ({ context, params }) => {
    const d = await context.queryClient.ensureQueryData(adminShopQuery(params.id));
    if (!d) throw notFound();
  },
  notFoundComponent: () => <p>Barbearia não encontrada.</p>,
  component: AdminFinance,
});

function AdminFinance() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(adminShopQuery(id));
  if (!data) return null;
  return (
    <div className="finance-workspace space-y-6">
      <Link to="/admin/barbearias/$id" params={{ id }} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> {data.shop.name}
      </Link>
      <div>
        <h1 className="text-3xl font-semibold">Financeiro</h1>
        <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted-foreground"><Eye className="h-4 w-4" /> Somente consulta. Apenas a barbearia pode registrar ou alterar lançamentos.</p>
      </div>
      <FinancePanel shopId={id} timezone={data.settings?.timezone ?? "America/Sao_Paulo"} readOnly />
    </div>
  );
}
