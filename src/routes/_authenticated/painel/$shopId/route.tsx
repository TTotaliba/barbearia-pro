import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { accessQuery } from "@/lib/access";

// Owner-only area of a shop. UX gate only: RLS + publish_site enforce ownership in the database.
export const Route = createFileRoute("/_authenticated/painel/$shopId")({
  beforeLoad: async ({ context, params }) => {
    const access = await context.queryClient.ensureQueryData(accessQuery());
    const shop = access.shops.find((s) => s.barbershop.id === params.shopId && s.role === "owner" && s.barbershop.status === "active");
    if (!shop) throw redirect({ to: "/dashboard" });
    return { ownedShop: shop.barbershop };
  },
  component: Outlet,
});
