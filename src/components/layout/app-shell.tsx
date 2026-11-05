import type { ReactNode } from "react";
import { Link, useMatches, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutDashboard, LogOut, Palette, Store, UserRound } from "lucide-react";
import { accessQuery } from "@/lib/access";
import { supabase } from "@/integrations/supabase/client";
import { Brand } from "./brand";

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    /** Render the page full-screen, without the app sidebar (e.g. site preview). */
    bare?: boolean;
  }
}

const linkClass = "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors hover:bg-sidebar-accent";
const activeClass = { className: "bg-sidebar-accent text-sidebar-primary" };

export function AppShell({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const bare = useMatches({ select: (ms) => ms.some((m) => m.staticData?.bare) });
  const { data: access } = useQuery(accessQuery());
  const ownedShops = access?.shops.filter((s) => s.role === "owner" && s.barbershop.status === "active") ?? [];

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  if (bare) return <>{children}</>;

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-64 shrink-0 flex-col bg-sidebar p-5 text-sidebar-foreground md:flex">
        <Brand />
        <nav className="mt-10 flex flex-1 flex-col gap-1">
          <Link to="/dashboard" className={linkClass} activeProps={activeClass}>
            <LayoutDashboard className="h-4 w-4" /> Início
          </Link>
          {access?.isPlatformAdmin && (
            <Link to="/admin/barbearias" className={linkClass} activeProps={activeClass}>
              <Store className="h-4 w-4" /> Barbearias
            </Link>
          )}
          {ownedShops.map((s) => (
            <Link key={s.barbershop.id} to="/painel/$shopId/site" params={{ shopId: s.barbershop.id }} className={linkClass} activeProps={activeClass}>
              <Palette className="h-4 w-4 shrink-0" />
              <span className="truncate">
                Personalização do Site
                {ownedShops.length > 1 && <span className="block text-xs opacity-60">{s.barbershop.name}</span>}
              </span>
            </Link>
          ))}
          <Link to="/perfil" className={linkClass} activeProps={activeClass}>
            <UserRound className="h-4 w-4" /> Meu perfil
          </Link>
        </nav>
        <button onClick={signOut} className="flex items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-sidebar-accent">
          <LogOut className="h-4 w-4" /> Sair
        </button>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-border px-5 py-3 md:hidden">
          <Brand className="text-lg" />
          <div className="flex flex-wrap justify-end gap-3 text-sm">
            {access?.isPlatformAdmin && <Link to="/admin/barbearias">Barbearias</Link>}
            {ownedShops[0] && (
              <Link to="/painel/$shopId/site" params={{ shopId: ownedShops[0].barbershop.id }}>Site</Link>
            )}
            <Link to="/perfil">Perfil</Link>
            <button onClick={signOut}>Sair</button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 p-6 md:p-10">{children}</main>
      </div>
    </div>
  );
}
