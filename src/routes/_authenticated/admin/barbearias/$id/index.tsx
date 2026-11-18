import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import type { ReactNode } from "react";
import { ArrowLeft, Clock, ExternalLink, Mail, MapPin, MessageCircle, Pencil, Phone, Power, Settings2, UserRound, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { adminShopQuery, formatDate, WEEKDAYS } from "@/features/barbershops/api";
import { resendOwnerInvite } from "@/features/barbershops/barbershops.functions";
import { formatPhone, whatsappLink } from "@/features/barbershops/schemas";
import { StatusBadge } from "@/features/barbershops/components/status-badge";
import { ShopLogo } from "@/features/barbershops/components/shop-logo";
import { useStatusToggle } from "@/features/barbershops/components/status-toggle";

export const Route = createFileRoute("/_authenticated/admin/barbearias/$id/")({
  head: () => ({ meta: [{ title: "Detalhes da barbearia — Superadmin BarberPro" }, { name: "robots", content: "noindex" }] }),
  loader: async ({ context, params }) => {
    const detail = await context.queryClient.ensureQueryData(adminShopQuery(params.id));
    if (!detail) throw notFound();
  },
  notFoundComponent: () => (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold">Barbearia não encontrada</h1>
      <Link to="/admin/barbearias" className="text-sm underline">Voltar para a lista</Link>
    </div>
  ),
  component: ShopDetail,
});

function ShopDetail() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(adminShopQuery(id));
  const toggle = useStatusToggle();
  const resend = useServerFn(resendOwnerInvite);
  const resendMutation = useMutation({
    mutationFn: (userId: string) => resend({ data: { barbershopId: id, userId, origin: window.location.origin } }),
    onSuccess: (r) => toast.success(`Convite reenviado para ${r.email}.`),
    onError: (e: Error) => toast.error(e.message),
  });

  if (!data) return null;
  const { shop, settings, owners, counts, hours } = data;

  return (
    <div className="space-y-6">
      <Link to="/admin/barbearias" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Barbearias
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <ShopLogo path={settings?.logo_url} name={shop.name} className="h-16 w-16 text-lg" />
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-semibold">{shop.name}</h1>
              <StatusBadge status={shop.status} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              /{shop.slug} · cadastrada em {formatDate(shop.created_at)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {shop.status === "active" && (
            <Button variant="outline" asChild>
              <a href={`/${shop.slug}`} target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4" /> Site público
              </a>
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link to="/admin/barbearias/$id/financeiro" params={{ id }}>
              <Wallet className="h-4 w-4" /> Financeiro
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/admin/barbearias/$id/editar" params={{ id }}>
              <Pencil className="h-4 w-4" /> Editar
            </Link>
          </Button>
          <Button
            variant={shop.status === "active" ? "destructive" : "default"}
            onClick={() => toggle.ask({ id: shop.id, name: shop.name, status: shop.status })}
          >
            <Power className="h-4 w-4" /> {shop.status === "active" ? "Suspender" : "Ativar"}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Barbeiros" value={counts.barbers} />
        <Stat label="Serviços" value={counts.services} />
        <Stat label="Clientes" value={counts.clients} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Proprietário" icon={<UserRound className="h-4 w-4 text-accent" />}>
          {owners.length === 0 && <p className="text-sm text-muted-foreground">Nenhum proprietário associado.</p>}
          {owners.map((o) => (
            <div key={o.membership_id} className="space-y-2">
              <div className="font-semibold">{o.full_name || "—"}</div>
              <div className="text-sm text-muted-foreground">{o.email}</div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                {o.activated ? (
                  <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-semibold text-success">Conta ativa</span>
                ) : (
                  <span className="rounded-full bg-accent/20 px-2.5 py-0.5 text-xs font-semibold text-accent-foreground">Convite pendente</span>
                )}
                <span className="text-xs text-muted-foreground">Permissão: Dono</span>
              </div>
              {!o.activated && (
                <Button size="sm" variant="outline" disabled={resendMutation.isPending} onClick={() => resendMutation.mutate(o.user_id)}>
                  Reenviar convite
                </Button>
              )}
            </div>
          ))}
        </Card>

        <Card title="Contato" icon={<Phone className="h-4 w-4 text-accent" />}>
          <dl className="space-y-3 text-sm">
            <Row icon={<MapPin className="h-4 w-4" />} value={shop.address} />
            <Row icon={<Phone className="h-4 w-4" />} value={formatPhone(shop.phone)} />
            <Row
              icon={<MessageCircle className="h-4 w-4" />}
              value={shop.whatsapp ? <a className="underline" href={whatsappLink(shop.whatsapp)} target="_blank" rel="noreferrer">{formatPhone(shop.whatsapp)}</a> : null}
            />
            <Row icon={<Mail className="h-4 w-4" />} value={shop.email} />
          </dl>
        </Card>

        <Card title="Configurações iniciais" icon={<Settings2 className="h-4 w-4 text-accent" />}>
          {settings ? (
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <dt className="text-muted-foreground">Fuso horário</dt><dd>{settings.timezone}</dd>
              <dt className="text-muted-foreground">Intervalo da agenda</dt><dd>{settings.slot_minutes} min</dd>
              <dt className="text-muted-foreground">Cancelamento</dt><dd>até {settings.cancel_policy_hours}h antes</dd>
              <dt className="text-muted-foreground">Cores</dt>
              <dd className="flex gap-2">
                {[settings.primary_color, settings.secondary_color].map((c) => (
                  // Shop brand colors are tenant data, not theme tokens.
                  <span key={c} className="h-5 w-5 rounded border border-border" style={{ backgroundColor: c }} title={c} />
                ))}
              </dd>
            </dl>
          ) : (
            <p className="text-sm text-destructive">Configurações não encontradas.</p>
          )}
        </Card>

        <Card title="Horário de funcionamento" icon={<Clock className="h-4 w-4 text-accent" />}>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            {hours.map((h) => (
              <div key={h.weekday} className="contents">
                <dt className="text-muted-foreground">{WEEKDAYS[h.weekday]}</dt>
                <dd>{h.closed ? "Fechado" : `${h.opens_at?.slice(0, 5)} – ${h.closes_at?.slice(0, 5)}`}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
      {toggle.dialog}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-soft">
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="mt-1 font-display text-3xl font-semibold">{value}</div>
    </div>
  );
}

function Card({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-6 shadow-soft">
      <div className="mb-4 flex items-center gap-2">
        {icon}
        <h2 className="font-semibold">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Row({ icon, value }: { icon: ReactNode; value: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 text-muted-foreground">{icon}</span>
      <span>{value || <span className="text-muted-foreground">Não informado</span>}</span>
    </div>
  );
}
