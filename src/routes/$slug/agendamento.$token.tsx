import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { CalendarDays, CheckCircle2, Clock, Hash, MessageCircle, Scissors, Store, User, Users, XCircle } from "lucide-react";
import { toast } from "sonner";
import { getPublicSite } from "@/features/site/site.functions";
import { brl } from "@/features/site/model";
import { getPublicAppointment, requestCancellation } from "@/features/booking/booking.functions";
import {
  bookingWhatsappMessage, cancelWhatsappMessage, formatDateKey, OPEN_STATUSES, STATUS_LABEL, waUrl, zonedParts,
  type PublicAppointment,
} from "@/features/booking/model";
import { BookingShell, StepTitle } from "@/features/booking/components/booking-shell";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/$slug/agendamento/$token")({
  loader: async ({ params }) => {
    const [site, appointment] = await Promise.all([
      getPublicSite({ data: { slug: params.slug } }),
      getPublicAppointment({ data: { token: params.token } }),
    ]);
    if (!site || !appointment || appointment.shop.slug !== params.slug.toLowerCase()) throw notFound();
    return { site, appointment };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `Seu agendamento — ${loaderData?.site.name ?? "Barbearia"}` },
      { name: "description", content: "Detalhes do seu agendamento na barbearia." },
      { property: "og:title", content: `Seu agendamento — ${loaderData?.site.name ?? "Barbearia"}` },
      { property: "og:description", content: "Detalhes do seu agendamento na barbearia." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  notFoundComponent: () => (
    <div className="flex min-h-screen items-center justify-center bg-site-ink p-6 text-center text-site-cream">
      <div>
        <h1 className="font-display text-3xl font-semibold">Agendamento não encontrado</h1>
        <Link to="/" className="mt-6 inline-block text-sm underline">Ir para o início</Link>
      </div>
    </div>
  ),
  component: ConfirmationPage,
});

const btn = "inline-flex items-center justify-center gap-2 px-6 py-4 text-xs font-semibold uppercase tracking-[0.16em] transition";

function ConfirmationPage() {
  const { slug } = Route.useParams();
  const { site, appointment: initial } = Route.useLoaderData();
  const [appt, setAppt] = useState<PublicAppointment>(initial);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const { dateKey, time } = zonedParts(appt.starts_at, appt.shop.timezone);
  const whatsapp = appt.shop.whatsapp;
  const open = OPEN_STATUSES.includes(appt.status);
  const future = new Date(appt.starts_at).getTime() > Date.now();

  const cancel = useMutation({
    mutationFn: () => requestCancellation({ data: { token: appt.token } }),
    onSuccess: (res) => {
      if (!res.ok) return toast.error(res.error);
      setAppt(res.appointment);
      setConfirmCancel(false);
      toast.success("Solicitação registrada. Agora envie a mensagem para a barbearia.");
    },
    onError: () => toast.error("Não foi possível registrar a solicitação."),
  });

  const shop = { name: site.name, slug, logoUrl: site.logoUrl, primaryColor: site.primaryColor, secondaryColor: site.secondaryColor };
  const statusTone =
    appt.status === "confirmed" || appt.status === "completed"
      ? "border-emerald-400/40 text-emerald-300"
      : appt.status === "scheduled"
        ? "border-[var(--shop-primary)]/60 text-[var(--shop-primary)]"
        : "border-site-cream/25 text-site-cream/70";

  return (
    <BookingShell shop={shop}>
      <div className="mb-2 flex items-center gap-3 text-[var(--shop-primary)]">
        {appt.status === "cancelled" ? <XCircle className="h-8 w-8" /> : <CheckCircle2 className="h-8 w-8" />}
      </div>
      <StepTitle
        eyebrow="Agendamento"
        title={appt.status === "scheduled" ? "Solicitação recebida!" : appt.status === "cancel_requested" ? "Cancelamento solicitado" : "Seu agendamento"}
      >
        {appt.status === "scheduled"
          ? "Seu horário já está reservado no sistema da barbearia e aguarda confirmação."
          : appt.status === "cancel_requested"
            ? "A barbearia vai analisar e efetivar o cancelamento. Envie a mensagem pelo WhatsApp para agilizar."
            : "Guarde este link para consultar seu agendamento."}
      </StepTitle>

      <dl className="divide-y divide-site-cream/10 border border-site-cream/12 bg-site-graphite/70">
        <Row icon={<User className="h-4 w-4" />} label="Cliente" value={appt.client_name} />
        <Row icon={<Scissors className="h-4 w-4" />} label="Serviço" value={`${appt.service_name} · ${brl(appt.price_cents)}`} />
        <Row icon={<Users className="h-4 w-4" />} label="Barbeiro" value={appt.professional} />
        <Row icon={<CalendarDays className="h-4 w-4" />} label="Data" value={formatDateKey(dateKey)} className="first-letter:uppercase" />
        <Row icon={<Clock className="h-4 w-4" />} label="Horário" value={time} />
        <Row icon={<Store className="h-4 w-4" />} label="Barbearia" value={appt.shop.name} />
        <Row icon={<Hash className="h-4 w-4" />} label="Código" value={appt.code} className="font-mono tracking-[0.2em]" />
        <div className="flex items-center gap-3 px-5 py-4">
          <span className="w-4" />
          <dt className="w-28 shrink-0 text-xs font-semibold uppercase tracking-[0.16em] text-site-cream/55">Status</dt>
          <dd><span data-status={appt.status} className={cn("inline-block border px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em]", statusTone)}>{STATUS_LABEL[appt.status]}</span></dd>
        </div>
      </dl>

      <p className="mt-4 text-xs text-site-cream/50">O pagamento é feito presencialmente na barbearia.</p>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        {whatsapp && appt.status !== "cancel_requested" && appt.status !== "cancelled" && (
          <a href={waUrl(whatsapp, bookingWhatsappMessage(appt))} target="_blank" rel="noreferrer" data-wa="booking" className={cn(btn, "bg-[var(--shop-primary)] text-[var(--shop-primary-fg)] hover:brightness-110")}>
            <MessageCircle className="h-4 w-4" /> Enviar pelo WhatsApp
          </a>
        )}
        {whatsapp && appt.status === "cancel_requested" && (
          <a href={waUrl(whatsapp, cancelWhatsappMessage(appt))} target="_blank" rel="noreferrer" data-wa="cancel" className={cn(btn, "bg-[var(--shop-primary)] text-[var(--shop-primary-fg)] hover:brightness-110")}>
            <MessageCircle className="h-4 w-4" /> Enviar pedido de cancelamento
          </a>
        )}
        {open && future && appt.status !== "cancel_requested" && !confirmCancel && (
          <button type="button" onClick={() => setConfirmCancel(true)} className={cn(btn, "border border-site-cream/25 text-site-cream/80 hover:border-site-cream/60")}>
            Solicitar cancelamento
          </button>
        )}
      </div>

      {confirmCancel && (
        <div className="mt-6 border border-site-cream/15 bg-site-graphite/70 p-5">
          <p className="text-sm">
            O cancelamento é feito pela barbearia. Vamos registrar o seu pedido{whatsapp ? " e abrir uma mensagem pronta para você enviar pelo WhatsApp" : ""}.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" disabled={cancel.isPending} onClick={() => cancel.mutate()} className={cn(btn, "bg-site-cream text-site-ink hover:brightness-95")}>
              {cancel.isPending ? "Registrando…" : "Confirmar solicitação"}
            </button>
            <button type="button" onClick={() => setConfirmCancel(false)} className={cn(btn, "text-site-cream/70")}>Voltar</button>
          </div>
        </div>
      )}

      {!whatsapp && appt.shop.phone && (
        <p className="mt-6 text-sm text-site-cream/70">Para falar com a barbearia, ligue para <a className="underline" href={`tel:${appt.shop.phone}`}>{appt.shop.phone}</a>.</p>
      )}

      <Link to="/$slug" params={{ slug }} className="mt-10 inline-block text-xs font-semibold uppercase tracking-[0.16em] text-site-cream/60 hover:text-site-cream">
        ← Voltar ao site
      </Link>
    </BookingShell>
  );
}

function Row({ icon, label, value, className }: { icon: React.ReactNode; label: string; value: string; className?: string }) {
  return (
    <div className="flex items-start gap-3 px-5 py-4">
      <span className="mt-0.5 text-[var(--shop-primary)]">{icon}</span>
      <dt className="w-28 shrink-0 text-xs font-semibold uppercase tracking-[0.16em] text-site-cream/55">{label}</dt>
      <dd className={cn("min-w-0 flex-1 text-sm", className)}>{value}</dd>
    </div>
  );
}
