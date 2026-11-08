import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { accessQuery } from "@/lib/access";

// Shop area for any active member (owner or barber). UX gate only: RLS and the
// SECURITY DEFINER RPCs enforce what each role can read and change in the database.
export const Route = createFileRoute("/_authenticated/painel/$shopId")({
  beforeLoad: async ({ context, params }) => {
    const access = await context.queryClient.ensureQueryData(accessQuery());
    const member = access.shops.find((s) => s.barbershop.id === params.shopId && s.barbershop.status === "active");
    if (!member) throw redirect({ to: "/dashboard" });
    return { shopMember: member, isOwner: member.role === "owner" };
  },
  component: Outlet,
});
