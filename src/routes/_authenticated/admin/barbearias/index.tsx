import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Eye, MoreHorizontal, Pencil, Plus, Power, Search, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { adminShopsQuery, formatDate } from "@/features/barbershops/api";
import { StatusBadge } from "@/features/barbershops/components/status-badge";
import { useStatusToggle } from "@/features/barbershops/components/status-toggle";

export const Route = createFileRoute("/_authenticated/admin/barbearias/")({
  head: () => ({ meta: [{ title: "Barbearias — Superadmin BarberPro" }, { name: "robots", content: "noindex" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(adminShopsQuery()),
  component: ShopsList,
});

function ShopsList() {
  const { data: shops } = useSuspenseQuery(adminShopsQuery());
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const toggle = useStatusToggle();

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return shops;
    return shops.filter((s) =>
      [s.name, s.slug, s.owner_name, s.owner_email].some((v) => v?.toLowerCase().includes(term)),
    );
  }, [shops, q]);

  const active = shops.filter((s) => s.status === "active").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-widest text-muted-foreground">Superadmin</p>
          <h1 className="mt-1 text-4xl font-semibold">Barbearias</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {shops.length} cadastrada{shops.length === 1 ? "" : "s"} · {active} ativa{active === 1 ? "" : "s"}
          </p>
        </div>
        <Button asChild>
          <Link to="/admin/barbearias/nova">
            <Plus className="h-4 w-4" /> Nova barbearia
          </Link>
        </Button>
      </div>

      {shops.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <Store className="mx-auto h-8 w-8 text-accent" />
          <h2 className="mt-3 text-xl font-semibold">Nenhuma barbearia ainda</h2>
          <p className="mt-1 text-sm text-muted-foreground">Cadastre a primeira barbearia e convide o proprietário.</p>
          <Button asChild className="mt-5">
            <Link to="/admin/barbearias/nova">Cadastrar barbearia</Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, slug ou proprietário" className="pl-9" />
          </div>
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Barbearia</th>
                  <th className="hidden px-4 py-3 font-medium md:table-cell">Proprietário</th>
                  <th className="hidden px-4 py-3 font-medium sm:table-cell">Cadastro</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="w-12 px-4 py-3"><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-muted/40">
                    <td className="px-4 py-3">
                      <Link to="/admin/barbearias/$id" params={{ id: s.id }} className="font-semibold hover:underline">
                        {s.name}
                      </Link>
                      <div className="text-xs text-muted-foreground">/b/{s.slug}</div>
                    </td>
                    <td className="hidden px-4 py-3 md:table-cell">
                      {s.owner_id ? (
                        <>
                          <div>{s.owner_name || "—"}</div>
                          <div className="text-xs text-muted-foreground">
                            {s.owner_email}
                            {!s.owner_activated && <span className="ml-1 text-accent">· convite pendente</span>}
                          </div>
                        </>
                      ) : (
                        <span className="text-muted-foreground">Sem proprietário</span>
                      )}
                    </td>
                    <td className="hidden px-4 py-3 text-muted-foreground sm:table-cell">{formatDate(s.created_at)}</td>
                    <td className="px-4 py-3"><StatusBadge status={s.status} /></td>
                    <td className="px-4 py-3">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label={`Ações de ${s.name}`}>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => navigate({ to: "/admin/barbearias/$id", params: { id: s.id } })}>
                            <Eye className="h-4 w-4" /> Visualizar
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => navigate({ to: "/admin/barbearias/$id/editar", params: { id: s.id } })}>
                            <Pencil className="h-4 w-4" /> Editar
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className={s.status === "active" ? "text-destructive focus:text-destructive" : ""}
                            onSelect={() => toggle.ask({ id: s.id, name: s.name, status: s.status })}
                          >
                            <Power className="h-4 w-4" /> {s.status === "active" ? "Suspender" : "Ativar"}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">Nenhuma barbearia encontrada.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
      {toggle.dialog}
    </div>
  );
}
