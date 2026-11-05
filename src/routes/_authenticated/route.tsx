import { createFileRoute, Outlet, redirect, useMatches } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/layout/app-shell";

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    /** Render the page full-screen, without the app sidebar (e.g. site preview). */
    bare?: boolean;
  }
}

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { redirect: location.href } });
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const bare = useMatches({ select: (ms) => ms.some((m) => m.staticData?.bare) });
  if (bare) return <Outlet />;
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
