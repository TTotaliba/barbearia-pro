import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { MessageCircle, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatPhone, whatsappLink } from "@/features/barbershops/schemas";
import { brl } from "@/features/site/model";
import { clientHistoryQuery, clientsQuery, shopAgendaContextQuery } from "@/features/booking/api";
import { formatDateKey, occupiesSlot, zonedParts } from "@/features/booking/model";
import { StatusBadge } from "@/features/booking/components/status-badge";

export const Route = createFileRoute("/_authenticated/painel/$shopId/clientes")({
  head: () => ({ meta: [{ title: "Clientes — BarberPro" }, { name: "robots", content: "noindex" }] }),
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(clientsQuery(params.shopId)),
      context.queryClient.ensureQueryData(shopAgendaContextQuery(params.shopId)),
    ]),
  component: ClientsPage,
});

function ClientsPage() {
  const { shopId } = Route.useParams();
  const { shopMember, isOwner } = Route.useRouteContext();
  const { data: clients } = useSuspenseQuery(clientsQuery(shopId));
  const { data: ctx } = useSuspenseQuery(shopAgendaContextQuery(shopId));
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const now = Date.now();

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return clients
      .filter((c) => !term || c.name.toLowerCase().includes(term) || (c.phone ?? "").includes(term.replace(/\D/g, "") || "§"))
      .map((c) => {
        const appts = c.appointments ?? [];
        const past = appts.filter((a) => new Date(a.starts_at).getTime() < now && a.status === "completed");
        const next = appts.filter((a) => new Date(a.starts_at).getTime() >= now && occupiesSlot(a.status)).sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
        const last = past.sort((a, b) => b.starts_at.localeCompare(a.starts_at))[0];
        return { ...c, total: appts.length, completed: past.length, next, last };
      });
  }, [clients, q, now]);
  const open = rows.find((r) => r.id === openId) ?? null;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm uppercase tracking-widest text-muted-foreground">{shopMember.barbershop.name}</p>
        <h1 className="mt-1 text-4xl font-semibold">{isOwner ? "Clientes" : "Meus clientes"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{isOwner ? "Todos os clientes da barbearia." : "Clientes que agendaram com você."}</p>
      </div>
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Buscar por nome ou telefone" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Nenhum cliente encontrado.</div>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {rows.map((c) => (
            <li key={c.id}>
              <button onClick={() => setOpenId(c.id)} className="flex w-full flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 text-left hover:bg-muted/60">
                <span className="min-w-0 flex-1 basis-full sm:basis-0">
                  <span className="block font-medium">{c.name}</span>
                  <span className="block text-sm text-muted-foreground">{formatPhone(c.phone) || "Sem telefone"}</span>
                </span>
                <span className="text-sm text-muted-foreground">
                  {c.next ? `Próximo: ${fmt(c.next.starts_at, ctx.timezone)}` : c.last ? `Último: ${fmt(c.last.starts_at, ctx.timezone)}` : ""}
                </span>
                <span className="text-sm tabular-nums text-muted-foreground">{c.completed} atendimento(s)</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {open && <ClientDetail shopId={shopId} client={open} tz={ctx.timezone} proName={(id) => ctx.professionals.find((p) => p.id === id)?.name ?? "—"} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}

const fmt = (iso: string, tz: string) => {
  const p = zonedParts(iso, tz);
  return `${formatDateKey(p.dateKey, { day: "2-digit", month: "2-digit" })} ${p.time}`;
};

function ClientDetail({ shopId, client, tz, proName }: { shopId: string; client: { id: string; name: string; phone: string | null; email: string | null; notes: string | null }; tz: string; proName: (id: string) => string }) {
  const history = useQuery(clientHistoryQuery(shopId, client.id));
  return (
    <div className="space-y-5">
      <SheetHeader className="text-left">
        <SheetTitle className="text-2xl">{client.name}</SheetTitle>
        <SheetDescription>
          {client.phone ? (
            <span className="flex flex-wrap items-center gap-3">
              <a className="underline" href={`tel:${client.phone}`}>{formatPhone(client.phone)}</a>
              <a className="inline-flex items-center gap-1 text-primary underline" href={whatsappLink(client.phone)} target="_blank" rel="noreferrer"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a>
            </span>
          ) : "Sem telefone"}
        </SheetDescription>
      </SheetHeader>
      {client.email && <p className="text-sm">{client.email}</p>}
      {client.notes && <p className="rounded-lg bg-muted p-3 text-sm">{client.notes}</p>}
      <section>
        <h3 className="mb-2 text-sm font-semibold">Histórico de atendimentos</h3>
        {history.isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : (
          <ul className="divide-y divide-border rounded-xl border border-border text-sm">
            {(history.data ?? []).map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span>
                  {fmt(h.starts_at, tz)}
                  <span className="block text-xs text-muted-foreground">{h.service_name} · {brl(h.price_cents)} · {proName(h.barber_id)}</span>
                </span>
                <StatusBadge status={h.status} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
