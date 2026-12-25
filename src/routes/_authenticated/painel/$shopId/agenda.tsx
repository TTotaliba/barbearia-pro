import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Ban, CalendarCheck2, CalendarClock, ChevronLeft, ChevronRight, CircleCheck, Clock3, Hourglass, Settings2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  appointmentsQuery, freeSlotsQuery, historyQuery, indicatorsQuery, shopAgendaContextQuery, timeOffQuery,
  type Professional, type StaffAppointment,
} from "@/features/booking/api";
import {
  addDaysKey, formatDateKey, occupiesSlot, STATUS_LABEL, STATUS_ORDER, todayKey, weekdayOfKey, zonedParts,
  type AppointmentStatus,
} from "@/features/booking/model";
import { AppointmentSheet } from "@/features/booking/components/appointment-sheet";
import { AgendaAssistant } from "@/features/booking/components/agenda-assistant";
import { STATUS_BAR, StatusBadge } from "@/features/booking/components/status-badge";
import { brl } from "@/features/site/model";

type View = "dia" | "semana" | "mes" | "lista";
const VIEWS: { id: View; label: string }[] = [
  { id: "dia", label: "Dia" },
  { id: "semana", label: "Semana" },
  { id: "mes", label: "Mês" },
  { id: "lista", label: "Lista" },
];

interface AgendaSearch {
  view?: View | undefined;
  date?: string | undefined;
  pro?: string | undefined;
  status?: AppointmentStatus | undefined;
  lista?: "proximos" | "historico" | undefined;
}

export const Route = createFileRoute("/_authenticated/painel/$shopId/agenda")({
  validateSearch: (s: Record<string, unknown>): AgendaSearch => ({
    view: VIEWS.some((v) => v.id === s["view"]) ? (s["view"] as View) : undefined,
    date: typeof s["date"] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s["date"]) ? s["date"] : undefined,
    pro: typeof s["pro"] === "string" ? s["pro"] : undefined,
    status: STATUS_ORDER.includes(s["status"] as AppointmentStatus) ? (s["status"] as AppointmentStatus) : undefined,
    lista: s["lista"] === "historico" ? "historico" : s["lista"] === "proximos" ? "proximos" : undefined,
  }),
  head: () => ({ meta: [{ title: "Agenda — BarberPro" }, { name: "robots", content: "noindex" }] }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(shopAgendaContextQuery(params.shopId)),
  component: AgendaPage,
});

function monthRange(key: string) {
  const first = `${key.slice(0, 8)}01`;
  const [y, m] = key.split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return [first, last] as const;
}

function AgendaPage() {
  const { shopId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { shopMember, isOwner } = Route.useRouteContext();
  const { data: ctx } = useSuspenseQuery(shopAgendaContextQuery(shopId));
  const tz = ctx.timezone;
  const today = todayKey(tz);
  const view = search.view ?? "dia";
  const date = search.date ?? today;
  const myId = shopMember.membershipId;
  const proFilter = isOwner ? search.pro ?? "all" : myId;
  const [selected, setSelected] = useState<StaffAppointment | null>(null);

  const setSearch = (patch: Partial<AgendaSearch>) => navigate({ search: (prev: AgendaSearch) => ({ ...prev, ...patch }), replace: true });

  const [from, to] = useMemo(() => {
    if (view === "semana") {
      const start = addDaysKey(date, -weekdayOfKey(date));
      return [start, addDaysKey(start, 6)] as const;
    }
    if (view === "mes") return monthRange(date);
    return [date, date] as const;
  }, [view, date]);

  const appts = useQuery({ ...appointmentsQuery(shopId, tz, from, to), enabled: view !== "lista" });
  const list = useQuery({ ...historyQuery(shopId, search.lista === "historico" ? "past" : "upcoming"), enabled: view === "lista" });
  const indicators = useQuery(indicatorsQuery(shopId, tz, isOwner ? (proFilter === "all" ? null : proFilter) : myId));

  const filter = (rows: StaffAppointment[]) =>
    rows.filter((a) => (proFilter === "all" || a.barber_id === proFilter) && (!search.status || a.status === search.status));
  const rows = filter(appts.data ?? []);
  const proName = (id: string) => ctx.professionals.find((p) => p.id === id)?.name ?? "—";

  const shift = (dir: 1 | -1) => {
    if (view === "dia") setSearch({ date: addDaysKey(date, dir) });
    else if (view === "semana") setSearch({ date: addDaysKey(date, 7 * dir) });
    else if (view === "mes") {
      const [y, m] = date.split("-").map(Number) as [number, number];
      setSearch({ date: new Date(Date.UTC(y, m - 1 + dir, 1)).toISOString().slice(0, 10) });
    }
  };
  const label =
    view === "dia"
      ? formatDateKey(date)
      : view === "semana"
        ? `${formatDateKey(from, { day: "numeric", month: "short" })} – ${formatDateKey(to, { day: "numeric", month: "short", year: "numeric" })}`
        : formatDateKey(date, { month: "long", year: "numeric" });

  const dayPros: Professional[] = (() => {
    if (!isOwner) return ctx.professionals.filter((p) => p.id === myId);
    if (proFilter !== "all") return ctx.professionals.filter((p) => p.id === proFilter);
    return ctx.professionals.filter((p) => p.active && (p.accepts_bookings || rows.some((a) => a.barber_id === p.id)));
  })();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-widest text-muted-foreground">{shopMember.barbershop.name}</p>
          <h1 className="mt-1 text-4xl font-semibold">{isOwner ? "Agenda da barbearia" : "Minha agenda"}</h1>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/painel/$shopId/horarios" params={{ shopId }}>
            <Settings2 className="h-4 w-4" /> {isOwner ? "Horários da equipe" : "Meus horários"}
          </Link>
        </Button>
      </div>

      {isOwner && <AgendaAssistant shopId={shopId} today={today} />}

      {/* indicators */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Indicator icon={<CalendarCheck2 className="h-4 w-4" />} label="Hoje" value={indicators.data?.today} />
        <Indicator icon={<CalendarClock className="h-4 w-4" />} label="Próximos" value={indicators.data?.upcoming} />
        <Indicator icon={<Hourglass className="h-4 w-4" />} label="Pendentes" value={indicators.data?.pending} highlight={!!indicators.data?.pending} />
        <Indicator icon={<CircleCheck className="h-4 w-4" />} label="Concluídos no mês" value={indicators.data?.completedMonth} />
        <Indicator icon={<XCircle className="h-4 w-4" />} label="Cancelados no mês" value={indicators.data?.cancelledMonth} />
      </div>

      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3">
        <div className="flex rounded-lg bg-muted p-1" role="tablist" aria-label="Visualização">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              role="tab"
              aria-selected={view === v.id}
              onClick={() => setSearch({ view: v.id })}
              className={cn("rounded-md px-3 py-1.5 text-sm transition-colors", view === v.id ? "bg-background font-semibold shadow-soft" : "text-muted-foreground hover:text-foreground")}
            >
              {v.label}
            </button>
          ))}
        </div>
        {view !== "lista" ? (
          <div className="flex items-center gap-1">
            <Button size="icon" variant="ghost" aria-label="Anterior" onClick={() => shift(-1)}><ChevronLeft className="h-4 w-4" /></Button>
            <Button size="sm" variant="outline" onClick={() => setSearch({ date: undefined })}>Hoje</Button>
            <Button size="icon" variant="ghost" aria-label="Próximo" onClick={() => shift(1)}><ChevronRight className="h-4 w-4" /></Button>
            <input
              type="date"
              aria-label="Escolher data"
              value={date}
              onChange={(e) => e.target.value && setSearch({ date: e.target.value })}
              className="ml-1 h-9 rounded-md border border-input bg-background px-2 text-sm"
            />
          </div>
        ) : (
          <div className="flex rounded-lg bg-muted p-1">
            {(["proximos", "historico"] as const).map((m) => (
              <button key={m} onClick={() => setSearch({ lista: m })} className={cn("rounded-md px-3 py-1.5 text-sm", (search.lista ?? "proximos") === m ? "bg-background font-semibold shadow-soft" : "text-muted-foreground")}>
                {m === "proximos" ? "Próximos" : "Histórico"}
              </button>
            ))}
          </div>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          {isOwner && (
            <Select value={proFilter} onValueChange={(v) => setSearch({ pro: v === "all" ? undefined : v })}>
              <SelectTrigger className="h-9 w-48" aria-label="Filtrar por profissional"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os profissionais</SelectItem>
                {ctx.professionals.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Select value={search.status ?? "all"} onValueChange={(v) => setSearch({ status: v === "all" ? undefined : (v as AppointmentStatus) })}>
            <SelectTrigger className="h-9 w-52" aria-label="Filtrar por status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os status</SelectItem>
              {STATUS_ORDER.map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {view !== "lista" && <h2 className="text-xl font-semibold first-letter:uppercase">{label}</h2>}
      {appts.isError && <p className="text-sm text-destructive">Não foi possível carregar a agenda.</p>}

      {view === "dia" && (
        dayPros.length === 0 ? (
          <Empty>Nenhum profissional atende pelo sistema ainda. {isOwner && <Link className="underline" to="/painel/$shopId/equipe" params={{ shopId }}>Configure a equipe</Link>}</Empty>
        ) : (
          <div className={cn("grid gap-4", dayPros.length > 1 && "lg:grid-cols-2 xl:grid-cols-3")}>
            {dayPros.map((p) => (
              <DayColumn key={p.id} shopId={shopId} tz={tz} date={date} pro={p} appointments={rows.filter((a) => a.barber_id === p.id)} onOpen={setSelected} showFree={!search.status} />
            ))}
          </div>
        )
      )}

      {view === "semana" && (
        <div className="grid gap-3 md:grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => addDaysKey(from, i)).map((d) => {
            const dayRows = rows.filter((a) => zonedParts(a.starts_at, tz).dateKey === d);
            return (
              <div key={d} className={cn("min-h-32 rounded-xl border border-border bg-card p-2", d === today && "ring-2 ring-accent")}>
                <button onClick={() => setSearch({ view: "dia", date: d })} className="mb-2 w-full text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground">
                  {formatDateKey(d, { weekday: "short", day: "numeric" })}
                </button>
                <div className="space-y-1.5">
                  {dayRows.map((a) => (
                    <button key={a.id} onClick={() => setSelected(a)} className={cn("w-full rounded-md border border-l-4 border-border bg-background px-2 py-1.5 text-left text-xs", STATUS_BAR[a.status], !occupiesSlot(a.status) && "opacity-60")}>
                      <span className="font-semibold tabular-nums">{zonedParts(a.starts_at, tz).time}</span> {a.client_name}
                      {isOwner && proFilter === "all" && <span className="block truncate text-muted-foreground">{proName(a.barber_id)}</span>}
                    </button>
                  ))}
                  {dayRows.length === 0 && <p className="px-1 text-xs text-muted-foreground">—</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view === "mes" && <MonthGrid from={from} to={to} today={today} rows={rows} tz={tz} onPick={(d) => setSearch({ view: "dia", date: d })} />}

      {view === "lista" && (
        list.isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : (
          <ListTable rows={filter(list.data ?? [])} tz={tz} proName={proName} showPro={isOwner} onOpen={setSelected} />
        )
      )}

      <AppointmentSheet shopId={shopId} appointment={selected} professionals={ctx.professionals} timezone={tz} isOwner={isOwner} onClose={() => setSelected(null)} />
    </div>
  );
}

function Indicator({ icon, label, value, highlight }: { icon: React.ReactNode; label: string; value: number | undefined; highlight?: boolean }) {
  return (
    <div className={cn("rounded-xl border border-border bg-card p-4 shadow-soft", highlight && "border-accent")}>
      <p className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">{icon} {label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums">{value ?? "–"}</p>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{children}</div>;
}

type DayItem =
  | { kind: "appt"; start: string; a: StaffAppointment }
  | { kind: "free"; start: string; end: string }
  | { kind: "block"; start: string; end: string; reason: string | null };

function DayColumn({ shopId, tz, date, pro, appointments, onOpen, showFree }: { shopId: string; tz: string; date: string; pro: Professional; appointments: StaffAppointment[]; onOpen: (a: StaffAppointment) => void; showFree: boolean }) {
  const free = useQuery({ ...freeSlotsQuery(pro.id, date, date), enabled: pro.active });
  const blocks = useQuery(timeOffQuery(shopId, tz, date, date));
  const items: DayItem[] = [
    ...appointments.map((a) => ({ kind: "appt" as const, start: a.starts_at, a })),
    ...(showFree ? (free.data ?? []).map((s) => ({ kind: "free" as const, start: s.start, end: s.end })) : []),
    ...(blocks.data ?? []).filter((b) => b.membership_id === pro.id).map((b) => ({ kind: "block" as const, start: b.starts_at, end: b.ends_at, reason: b.reason })),
  ].sort((x, y) => x.start.localeCompare(y.start));
  const freeCount = free.data?.length ?? 0;

  const time = (iso: string) => {
    const p = zonedParts(iso, tz);
    return p.dateKey === date ? p.time : p.dateKey < date ? "00:00" : "24:00";
  };

  return (
    <section className="rounded-xl border border-border bg-card" aria-label={`Agenda de ${pro.name}`}>
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <h3 className="font-semibold">{pro.name}</h3>
          <p className="text-xs text-muted-foreground">
            {appointments.filter((a) => occupiesSlot(a.status)).length} agendado(s) · {freeCount} livre(s) · intervalo {pro.slot_minutes} min
          </p>
        </div>
        {!pro.accepts_bookings && <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">Fora do site</span>}
      </header>
      <ul className="divide-y divide-border">
        {items.length === 0 && <li className="p-4 text-sm text-muted-foreground">Sem horários de trabalho ou agendamentos neste dia.</li>}
        {items.map((it, i) =>
          it.kind === "appt" ? (
            <li key={it.a.id}>
              <button onClick={() => onOpen(it.a)} className={cn("flex w-full flex-wrap items-start gap-x-3 gap-y-1 border-l-4 px-4 py-3 text-left transition-colors hover:bg-muted/60", STATUS_BAR[it.a.status], !occupiesSlot(it.a.status) && "opacity-60")}>
                <span className="w-12 shrink-0 pt-0.5 font-semibold tabular-nums">{time(it.a.starts_at)}</span>
                <span className="min-w-32 flex-1">
                  <span className="block truncate font-medium">{it.a.client_name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{it.a.service_name} · {brl(it.a.price_cents)}</span>
                </span>
                <StatusBadge status={it.a.status} />
              </button>
            </li>
          ) : it.kind === "free" ? (
            <li key={`f${i}`} className="flex items-center gap-3 px-4 py-2 text-sm text-muted-foreground">
              <span className="w-12 shrink-0 tabular-nums">{time(it.start)}</span>
              <span className="flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" /> Livre</span>
            </li>
          ) : (
            <li key={`b${i}`} className="flex items-center gap-3 bg-muted/50 px-4 py-2 text-sm">
              <span className="w-12 shrink-0 tabular-nums text-muted-foreground">{time(it.start)}</span>
              <span className="flex items-center gap-1.5 text-muted-foreground"><Ban className="h-3.5 w-3.5" /> Bloqueado até {time(it.end)}{it.reason ? ` · ${it.reason}` : ""}</span>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

function MonthGrid({ from, to, today, rows, tz, onPick }: { from: string; to: string; today: string; rows: StaffAppointment[]; tz: string; onPick: (d: string) => void }) {
  const lead = weekdayOfKey(from);
  const count = Number(to.slice(8));
  const byDay = new Map<string, StaffAppointment[]>();
  for (const a of rows) {
    const k = zonedParts(a.starts_at, tz).dateKey;
    byDay.set(k, [...(byDay.get(k) ?? []), a]);
  }
  return (
    <div className="rounded-xl border border-border bg-card p-2">
      <div className="grid grid-cols-7 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => <div key={d} className="py-2">{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => <div key={`l${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const d = addDaysKey(from, i);
          const list = byDay.get(d) ?? [];
          const active = list.filter((a) => occupiesSlot(a.status)).length;
          const pending = list.filter((a) => a.status === "scheduled" || a.status === "cancel_requested").length;
          return (
            <button key={d} onClick={() => onPick(d)} className={cn("flex aspect-square flex-col items-start rounded-lg border border-border p-1.5 text-left text-xs transition-colors hover:bg-muted sm:aspect-auto sm:min-h-20", d === today && "ring-2 ring-accent")}>
              <span className="font-semibold">{i + 1}</span>
              {active > 0 && <span className="mt-auto rounded bg-primary/10 px-1 text-[11px] text-primary">{active} <span className="hidden sm:inline">agend.</span></span>}
              {pending > 0 && <span className="mt-0.5 rounded bg-accent/20 px-1 text-[11px]">{pending} <span className="hidden sm:inline">pend.</span></span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ListTable({ rows, tz, proName, showPro, onOpen }: { rows: StaffAppointment[]; tz: string; proName: (id: string) => string; showPro: boolean; onOpen: (a: StaffAppointment) => void }) {
  if (!rows.length) return <Empty>Nenhum agendamento encontrado.</Empty>;
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
      {rows.map((a) => {
        const p = zonedParts(a.starts_at, tz);
        return (
          <li key={a.id}>
            <button onClick={() => onOpen(a)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-muted/60">
              <span className="w-28 shrink-0 text-sm tabular-nums">
                {formatDateKey(p.dateKey, { day: "2-digit", month: "2-digit", year: "2-digit" })} <span className="font-semibold">{p.time}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{a.client_name}</span>
                <span className="block truncate text-xs text-muted-foreground">{a.service_name} · {brl(a.price_cents)}{showPro ? ` · ${proName(a.barber_id)}` : ""}</span>
              </span>
              <StatusBadge status={a.status} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
