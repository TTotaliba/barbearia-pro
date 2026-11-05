import type { ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutDashboard, LogOut, Store, UserRound } from "lucide-react";
import { accessQuery } from "@/lib/access";
import { supabase } from "@/integrations/supabase/client";
import { Brand } from "./brand";

const baseNav = [
  { to: "/dashboard", label: "Início", icon: LayoutDashboard },
  { to: "/perfil", label: "Meu perfil", icon: UserRound },
] as const;
const adminNav = [{ to: "/admin/barbearias", label: "Barbearias", icon: Store }] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: access } = useQuery(accessQuery());
  const nav = access?.isPlatformAdmin ? [baseNav[0], ...adminNav, baseNav[1]] : baseNav;

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-64 shrink-0 flex-col bg-sidebar p-5 text-sidebar-foreground md:flex">
        <Brand />
        <nav className="mt-10 flex flex-1 flex-col gap-1">
          {nav.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors hover:bg-sidebar-accent"
              activeProps={{ className: "bg-sidebar-accent text-sidebar-primary" }}
            >
              <Icon className="h-4 w-4" /> {label}
            </Link>
          ))}
        </nav>
        <button onClick={signOut} className="flex items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-sidebar-accent">
          <LogOut className="h-4 w-4" /> Sair
        </button>
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-border px-5 py-3 md:hidden">
          <Brand className="text-lg" />
          <div className="flex gap-3 text-sm">
            {access?.isPlatformAdmin && <Link to="/admin/barbearias">Barbearias</Link>}
            <Link to="/perfil">Perfil</Link>
            <button onClick={signOut}>Sair</button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 p-6 md:p-10">{children}</main>
      </div>
    </div>
  );
}
