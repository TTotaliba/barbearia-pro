import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { accessQuery } from "@/lib/access";

// UX gate only: every admin read/write is also checked in the database.
export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async ({ context }) => {
    const access = await context.queryClient.ensureQueryData(accessQuery());
    if (!access.isPlatformAdmin) throw redirect({ to: "/dashboard" });
  },
  component: () => <Outlet />,
});
