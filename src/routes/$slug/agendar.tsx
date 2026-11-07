import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Check, Clock, Loader2, Scissors, User, Users } from "lucide-react";
import { toast } from "sonner";
import { getPublicSite } from "@/features/site/site.functions";
import { getBookingAction, brl } from "@/features/site/model";
import { digitsOnly, formatPhone } from "@/features/barbershops/schemas";
import { bookAppointment, getAvailableSlots, getBookingOptions } from "@/features/booking/booking.functions";
import { addDaysKey, formatDateKey, groupSlotsByDay, todayKey, weekdayOfKey } from "@/features/booking/model";
import { BookingShell, StepTitle } from "@/features/booking/components/booking-shell";
import { cn } from "@/lib/utils";

const DAYS_AHEAD = 30;
const STEPS = ["Seus dados", "Serviço", "Profissional", "Data e horário", "Confirmar"];

export const Route = createFileRoute("/$slug/agendar")({
  loader: async ({ params }) => {
    const [site, options] = await Promise.all([
      getPublicSite({ data: { slug: params.slug } }),
      getBookingOptions({ data: { slug: params.slug } }),
    ]);
    if (!site || !options) throw notFound();
    return { site, options };
  },
  head: ({ loaderData }) => {
    const name = loaderData?.site.name ?? "Barbearia";
    const desc = `Agende seu horário na ${name} em poucos passos, sem precisar criar conta.`;
    return {
      meta: [
        { title: `Agendar horário — ${name}` },
        { name: "description", content: desc },
        { property: "og:title", content: `Agendar horário — ${name}` },
        { property: "og:description", content: desc },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  notFoundComponent: () => (
    <div className="flex min-h-screen items-center justify-center bg-site-ink p-6 text-center text-site-cream">
      <div>
        <h1 className="font-display text-3xl font-semibold">Barbearia indisponível</h1>
        <Link to="/" className="mt-6 inline-block text-sm underline">Ir para o início</Link>
      </div>
    </div>
  ),
  component: BookingPage,
});

const card = "w-full border border-site-cream/12 bg-site-graphite/70 p-4 text-left transition-colors hover:border-[var(--shop-primary)]/60";
const selected = "border-[var(--shop-primary)] bg-[color-mix(in_oklab,var(--shop-primary)_14%,var(--site-graphite))]";
const input = "w-full border border-site-cream/15 bg-site-graphite px-4 py-3.5 text-base text-site-cream placeholder:text-site-cream/35 focus:border-[var(--shop-primary)] focus:outline-none";
const primaryBtn = "inline-flex items-center justify-center gap-2 bg-[var(--shop-primary)] px-6 py-4 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--shop-primary-fg)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40";

function BookingPage() {
  const { slug } = Route.useParams();
  const { site, options } = Route.useLoaderData();
  const navigate = useNavigate();
  const tz = options.timezone;

  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [professionalId, setProfessionalId] = useState<string | null | undefined>(undefined); // null = any
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<{ iso: string; time: string } | null>(null);
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(todayKey(tz)), [tz]);

  const service = options.services.find((s) => s.id === serviceId) ?? null;
  const professional = professionalId ? options.professionals.find((p) => p.id === professionalId) : null;
  const phoneDigits = digitsOnly(phone);
  const dataValid = name.trim().length >= 2 && phoneDigits.length >= 10 && phoneDigits.length <= 13;

  const slots = useQuery({
    queryKey: ["public-slots", slug, professionalId ?? "any", today],
    enabled: step >= 3 && professionalId !== undefined && !!today,
    staleTime: 20_000,
    refetchInterval: 60_000,
    queryFn: () => getAvailableSlots({ data: { slug, professionalId: professionalId ?? null, from: today!, to: addDaysKey(today!, DAYS_AHEAD - 1) } }),
  });
  const byDay = useMemo(() => groupSlotsByDay(slots.data ?? [], tz), [slots.data, tz]);
  const days = useMemo(() => (today ? Array.from({ length: DAYS_AHEAD }, (_, i) => addDaysKey(today, i)) : []), [today]);

  // Keep a chosen day/time only while it is still offered.
  useEffect(() => {
    if (!slots.data) return;
    if (day && !byDay.has(day)) setDay(null);
    if (slot && !(slots.data ?? []).includes(slot.iso)) setSlot(null);
    if (!day) {
      const first = days.find((d) => byDay.has(d));
      if (first) setDay(first);
    }
  }, [slots.data, byDay, days, day, slot]);

  const book = useMutation({
    mutationFn: () =>
      bookAppointment({
        data: { slug, serviceId: serviceId!, professionalId: professionalId ?? null, startsAt: slot!.iso, name: name.trim(), phone: phoneDigits },
      }),
    onSuccess: (res) => {
      if (res.ok) {
        navigate({ to: "/$slug/agendamento/$token", params: { slug, token: res.appointment.token } });
        return;
      }
      toast.error(res.error);
      if (/horário/i.test(res.error)) {
        setSlot(null);
        setStep(3);
        slots.refetch();
      }
    },
    onError: () => toast.error("Não foi possível concluir o agendamento. Tente novamente."),
  });

  const shop = { name: site.name, slug, logoUrl: site.logoUrl, primaryColor: site.primaryColor, secondaryColor: site.secondaryColor };

  if (!options.services.length || !options.professionals.length) {
    const fallback = getBookingAction({ name: site.name, whatsapp: site.whatsapp, phone: site.phone });
    return (
      <BookingShell shop={shop}>
        <StepTitle eyebrow="Agendamento" title="Agendamento online indisponível">
          No momento esta barbearia não está recebendo agendamentos pelo site.
        </StepTitle>
        {fallback.kind !== "contact" && (
          <a href={fallback.href} target="_blank" rel="noreferrer" className={primaryBtn}>
            Falar com a barbearia
          </a>
        )}
      </BookingShell>
    );
  }

  const canNext = [dataValid, !!service, professionalId !== undefined, !!slot, true][step];

  return (
    <BookingShell shop={shop}>
      {/* progress */}
      <ol className="mb-10 grid grid-cols-5 gap-1.5" aria-label="Etapas do agendamento">
        {STEPS.map((label, i) => (
          <li key={label} className="space-y-2">
            <span className={cn("block h-1", i <= step ? "bg-[var(--shop-primary)]" : "bg-site-cream/15")} />
            <span className={cn("hidden text-[10px] font-semibold uppercase tracking-[0.14em] sm:block", i === step ? "text-site-cream" : "text-site-cream/45")}>
              {label}
            </span>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (dataValid) setStep(1);
          }}
          className="space-y-5"
        >
          <StepTitle eyebrow="Passo 1 de 5" title="Seus dados">Sem cadastro: usamos apenas para identificar o seu agendamento.</StepTitle>
          <label className="block space-y-2">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-site-cream/70">Nome</span>
            <input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Seu nome" autoComplete="name" maxLength={100} autoFocus />
          </label>
          <label className="block space-y-2">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-site-cream/70">Telefone / WhatsApp</span>
            <input
              className={input}
              value={phone}
              onChange={(e) => setPhone(formatPhone(digitsOnly(e.target.value).slice(0, 13)))}
              placeholder="(11) 98765-4321"
              inputMode="tel"
              autoComplete="tel"
            />
            {phone && phoneDigits.length < 10 && <span className="text-xs text-site-cream/55">Informe o DDD + número.</span>}
          </label>
          <button type="submit" disabled={!dataValid} className={cn(primaryBtn, "w-full sm:w-auto")}>
            Continuar <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      )}

      {step === 1 && (
        <section>
          <StepTitle eyebrow="Passo 2 de 5" title="Escolha o serviço" />
          <div className="grid gap-3">
            {options.services.map((s) => (
              <button key={s.id} type="button" onClick={() => { setServiceId(s.id); setStep(2); }} className={cn(card, s.id === serviceId && selected)}>
                <span className="flex items-baseline justify-between gap-4">
                  <span className="font-display text-xl">{s.name}</span>
                  <span className="shrink-0 font-display text-lg text-[var(--shop-primary)]">{brl(s.price_cents)}</span>
                </span>
                {s.description && <span className="mt-1 block text-sm text-site-cream/60">{s.description}</span>}
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 2 && (
        <section>
          <StepTitle eyebrow="Passo 3 de 5" title="Escolha o profissional" />
          <div className="grid gap-3 sm:grid-cols-2">
            <button type="button" onClick={() => { setProfessionalId(null); setSlot(null); setDay(null); setStep(3); }} className={cn(card, "sm:col-span-2", professionalId === null && selected)}>
              <span className="flex items-center gap-3">
                <Users className="h-5 w-5 text-[var(--shop-primary)]" />
                <span>
                  <span className="block font-display text-xl">Qualquer profissional disponível</span>
                  <span className="text-sm text-site-cream/60">Mostramos todos os horários livres da equipe.</span>
                </span>
              </span>
            </button>
            {options.professionals.map((p) => (
              <button key={p.id} type="button" onClick={() => { setProfessionalId(p.id); setSlot(null); setDay(null); setStep(3); }} className={cn(card, professionalId === p.id && selected)}>
                <span className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-site-cream/10 font-display text-sm">
                    {p.name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")}
                  </span>
                  <span className="font-display text-lg">{p.name}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 3 && (
        <section>
          <StepTitle eyebrow="Passo 4 de 5" title="Data e horário">
            {professional ? `Horários livres de ${professional.name}.` : "Horários com pelo menos um profissional livre."}
          </StepTitle>
          {slots.isLoading || !today ? (
            <p className="flex items-center gap-2 text-sm text-site-cream/60"><Loader2 className="h-4 w-4 animate-spin" /> Carregando horários…</p>
          ) : slots.isError ? (
            <p className="text-sm text-site-cream/70">Não foi possível carregar os horários. <button className="underline" onClick={() => slots.refetch()}>Tentar novamente</button></p>
          ) : byDay.size === 0 ? (
            <p className="border border-site-cream/12 p-6 text-sm text-site-cream/70">
              Não há horários livres nos próximos {DAYS_AHEAD} dias{professional ? " para este profissional" : ""}. Tente outro profissional.
            </p>
          ) : (
            <>
              <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-3" role="listbox" aria-label="Datas">
                {days.map((d) => {
                  const available = byDay.has(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      role="option"
                      aria-selected={d === day}
                      disabled={!available}
                      onClick={() => { setDay(d); setSlot(null); }}
                      className={cn(
                        "flex w-16 shrink-0 flex-col items-center border border-site-cream/12 py-3 transition-colors",
                        available ? "hover:border-[var(--shop-primary)]/60" : "cursor-not-allowed opacity-30",
                        d === day && selected,
                      )}
                    >
                      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-site-cream/60">
                        {d === today ? "Hoje" : formatDateKey(d, { weekday: "short" }).replace(".", "")}
                      </span>
                      <span className="font-display text-2xl">{Number(d.slice(8))}</span>
                      <span className="text-[10px] uppercase text-site-cream/50">{formatDateKey(d, { month: "short" }).replace(".", "")}</span>
                    </button>
                  );
                })}
              </div>
              {day && (
                <div className="mt-6">
                  <p className="mb-3 flex items-center gap-2 text-sm capitalize text-site-cream/75">
                    <CalendarDays className="h-4 w-4 text-[var(--shop-primary)]" /> {formatDateKey(day)}
                    <span className="sr-only">{weekdayOfKey(day)}</span>
                  </p>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {(byDay.get(day) ?? []).map((s) => (
                      <button
                        key={s.iso}
                        type="button"
                        onClick={() => setSlot(s)}
                        className={cn("border border-site-cream/15 py-3 text-center font-semibold tabular-nums transition-colors hover:border-[var(--shop-primary)]", slot?.iso === s.iso && "border-[var(--shop-primary)] bg-[var(--shop-primary)] text-[var(--shop-primary-fg)]")}
                      >
                        {s.time}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {step === 4 && service && slot && day && (
        <section>
          <StepTitle eyebrow="Passo 5 de 5" title="Confirme seu agendamento">O pagamento é feito na barbearia.</StepTitle>
          <dl className="divide-y divide-site-cream/10 border border-site-cream/12 bg-site-graphite/70">
            <Row icon={<User className="h-4 w-4" />} label="Cliente" value={`${name.trim()} · ${formatPhone(phoneDigits)}`} />
            <Row icon={<Scissors className="h-4 w-4" />} label="Serviço" value={`${service.name} · ${brl(service.price_cents)}`} />
            <Row icon={<Users className="h-4 w-4" />} label="Profissional" value={professional?.name ?? "Qualquer profissional disponível"} />
            <Row icon={<CalendarDays className="h-4 w-4" />} label="Data" value={formatDateKey(day)} capitalize />
            <Row icon={<Clock className="h-4 w-4" />} label="Horário" value={slot.time} />
          </dl>
          <button type="button" disabled={book.isPending} onClick={() => book.mutate()} className={cn(primaryBtn, "mt-6 w-full")}>
            {book.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {book.isPending ? "Reservando…" : "Confirmar agendamento"}
          </button>
        </section>
      )}

      {/* navigation */}
      <div className="mt-10 flex items-center justify-between gap-3">
        {step > 0 ? (
          <button type="button" onClick={() => setStep(step - 1)} className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-site-cream/70 hover:text-site-cream">
            <ArrowLeft className="h-4 w-4" /> Voltar
          </button>
        ) : <span />}
        {step === 3 && (
          <button type="button" disabled={!canNext} onClick={() => setStep(4)} className={primaryBtn}>
            Continuar <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </BookingShell>
  );
}

function Row({ icon, label, value, capitalize }: { icon: React.ReactNode; label: string; value: string; capitalize?: boolean }) {
  return (
    <div className="flex items-start gap-3 px-5 py-4">
      <span className="mt-0.5 text-[var(--shop-primary)]">{icon}</span>
      <dt className="w-28 shrink-0 text-xs font-semibold uppercase tracking-[0.16em] text-site-cream/55">{label}</dt>
      <dd className={cn("min-w-0 flex-1 text-sm", capitalize && "first-letter:uppercase")}>{value}</dd>
    </div>
  );
}
