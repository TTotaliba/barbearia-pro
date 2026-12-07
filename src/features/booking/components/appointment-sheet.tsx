import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Check, CheckCheck, Hash, MessageCircle, Phone, Scissors, UserX, X } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatPhone, whatsappLink } from "@/features/barbershops/schemas";
import { brl } from "@/features/site/model";
import {
  clientHistoryQuery, freeSlotsQuery, rescheduleAppointment, setAppointmentStatus,
  type Professional, type StaffAppointment,
} from "../api";
import { formatDateKey, todayKey, zonedParts, type AppointmentStatus } from "../model";
import { StatusBadge } from "./status-badge";
import { PaymentSection } from "@/features/finance/components/payment-section";
import { accessQuery } from "@/lib/access";

export function AppointmentSheet({
  shopId,
  appointment,
  professionals,
  timezone,
  isOwner,
  onClose,
}: {
  shopId: string;
  appointment: StaffAppointment | null;
  professionals: Professional[];
  timezone: string;
  isOwner: boolean;
  onClose: () => void;
}) {
  return (
    <Sheet open={!!appointment} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {appointment && (
          <Details key={appointment.id} shopId={shopId} a={appointment} professionals={professionals} tz={timezone} isOwner={isOwner} onClose={onClose} />
        )}
      </SheetContent>
    </Sheet>
  );
}

function Details({ shopId, a, professionals, tz, isOwner, onClose }: { shopId: string; a: StaffAppointment; professionals: Professional[]; tz: string; isOwner: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const { dateKey, time } = zonedParts(a.starts_at, tz);
  const end = zonedParts(a.ends_at, tz).time;
  const pro = professionals.find((p) => p.id === a.barber_id);
  const clientName = a.client_name || a.clients?.name || "Cliente";
  const phone = a.clients?.phone ?? null;
  const today = todayKey(tz);
  const canClose = dateKey <= today; // complete / no-show on the day or after
  const open = a.status === "scheduled" || a.status === "confirmed" || a.status === "cancel_requested";

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["appointments", shopId] });
    qc.invalidateQueries({ queryKey: ["free-slots"] });
  };
  const status = useMutation({
    mutationFn: (s: AppointmentStatus) => setAppointmentStatus(a.id, s),
    onSuccess: (_d, s) => {
      toast.success(
        s === "confirmed" ? "Agendamento confirmado." : s === "completed" ? "Atendimento concluído." : s === "cancelled" ? "Agendamento cancelado. O horário voltou a ficar livre." : s === "no_show" ? "Marcado como não compareceu." : "Status atualizado.",
      );
      setConfirmCancel(false);
      refresh();
      if (s !== "completed") onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const access = useQuery(accessQuery());
  const canFinance = !!access.data?.shops.find((s) => s.barbershop.id === shopId)?.canManageFinance;
  const history = useQuery({ ...clientHistoryQuery(shopId, a.client_id), enabled: !rescheduling });

  return (
    <div className="space-y-6">
      <SheetHeader className="text-left">
        <div className="flex items-center gap-2"><StatusBadge status={a.status} /></div>
        <SheetTitle className="text-2xl">{clientName}</SheetTitle>
        <SheetDescription className="first-letter:uppercase">
          {formatDateKey(dateKey)} · {time}–{end}
        </SheetDescription>
      </SheetHeader>

      {a.status === "cancel_requested" && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm">
          O cliente solicitou o cancelamento pelo site. Cancele para liberar o horário ou mantenha o agendamento.
        </p>
      )}

      <dl className="space-y-3 rounded-xl border border-border bg-card p-4 text-sm">
        <Item icon={<Scissors className="h-4 w-4" />} label="Serviço">{a.service_name ?? "—"} · {brl(a.price_cents)}</Item>
        <Item icon={<CalendarClock className="h-4 w-4" />} label="Profissional">{pro?.name ?? "—"}</Item>
        <Item icon={<Phone className="h-4 w-4" />} label="Telefone">
          {phone ? (
            <span className="flex flex-wrap items-center gap-2">
              <a className="underline" href={`tel:${phone}`}>{formatPhone(phone)}</a>
              <a className="inline-flex items-center gap-1 text-xs text-primary underline" href={whatsappLink(phone)} target="_blank" rel="noreferrer">
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </a>
            </span>
          ) : "—"}
        </Item>
        <Item icon={<Hash className="h-4 w-4" />} label="Código"><span className="font-mono tracking-widest">{a.code ?? "—"}</span> · {a.source === "online" ? "Agendado pelo site" : "Agendado pela equipe"}</Item>
        {a.clients?.notes && <Item icon={<span className="h-4 w-4" />} label="Observações">{a.clients.notes}</Item>}
      </dl>

      {a.status === "completed" && <PaymentSection shopId={shopId} appointmentId={a.id} priceCents={a.price_cents} canManage={canFinance} isOwner={isOwner} />}

      {!rescheduling && (
        <div className="grid grid-cols-2 gap-2">
          {(a.status === "scheduled" || a.status === "cancel_requested") && (
            <Button onClick={() => status.mutate("confirmed")} disabled={status.isPending}>
              <Check className="h-4 w-4" /> {a.status === "cancel_requested" ? "Manter agendamento" : "Confirmar"}
            </Button>
          )}
          {open && canClose && (
            <Button variant="secondary" onClick={() => status.mutate("completed")} disabled={status.isPending}>
              <CheckCheck className="h-4 w-4" /> Concluir atendimento
            </Button>
          )}
          {open && (
            <Button variant="outline" onClick={() => setRescheduling(true)}>
              <CalendarClock className="h-4 w-4" /> Remarcar
            </Button>
          )}
          {open && canClose && (
            <Button variant="outline" onClick={() => status.mutate("no_show")} disabled={status.isPending}>
              <UserX className="h-4 w-4" /> Não compareceu
            </Button>
          )}
          {open && (
            <Button variant="destructive" className="col-span-2" onClick={() => setConfirmCancel(true)}>
              <X className="h-4 w-4" /> Cancelar agendamento
            </Button>
          )}
          {(a.status === "cancelled" || a.status === "no_show") && new Date(a.starts_at) > new Date() && (
            <Button variant="outline" className="col-span-2" onClick={() => status.mutate("confirmed")} disabled={status.isPending}>
              Reativar agendamento
            </Button>
          )}
        </div>
      )}

      {rescheduling && (
        <Reschedule shopId={shopId} a={a} professionals={professionals} tz={tz} isOwner={isOwner} onDone={() => { refresh(); onClose(); }} onCancel={() => setRescheduling(false)} />
      )}

      {!rescheduling && (
        <section>
          <h3 className="mb-2 text-sm font-semibold">Histórico do cliente</h3>
          {history.isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando…</p>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border text-sm">
              {(history.data ?? []).map((h) => {
                const p = zonedParts(h.starts_at, tz);
                return (
                  <li key={h.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span>
                      {formatDateKey(p.dateKey, { day: "2-digit", month: "2-digit", year: "2-digit" })} {p.time}
                      <span className="block text-xs text-muted-foreground">{h.service_name} · {brl(h.price_cents)}</span>
                    </span>
                    <StatusBadge status={h.status} />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar este agendamento?</AlertDialogTitle>
            <AlertDialogDescription>O horário de {time} voltará a ficar disponível para novos agendamentos.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); status.mutate("cancelled"); }} disabled={status.isPending}>
              Cancelar agendamento
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Item({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 text-muted-foreground">{icon}</span>
      <div className="min-w-0">
        <dt className="text-xs uppercase tracking-wider text-muted-foreground">{label}</dt>
        <dd>{children}</dd>
      </div>
    </div>
  );
}

function Reschedule({ shopId, a, professionals, tz, isOwner, onDone, onCancel }: { shopId: string; a: StaffAppointment; professionals: Professional[]; tz: string; isOwner: boolean; onDone: () => void; onCancel: () => void }) {
  const [pro, setPro] = useState(a.barber_id);
  const [date, setDate] = useState(zonedParts(a.starts_at, tz).dateKey);
  const [slot, setSlot] = useState<string | null>(null);
  const slots = useQuery({ ...freeSlotsQuery(pro, date, date), enabled: !!date });
  const save = useMutation({
    mutationFn: () => rescheduleAppointment(a.id, slot!, pro),
    onSuccess: () => { toast.success("Agendamento remarcado."); onDone(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const options = professionals.filter((p) => p.active);
  void shopId;

  return (
    <section className="space-y-4 rounded-xl border border-border bg-muted/40 p-4">
      <h3 className="font-semibold">Remarcar</h3>
      {isOwner && (
        <div className="space-y-1.5">
          <Label>Profissional</Label>
          <Select value={pro} onValueChange={(v) => { setPro(v); setSlot(null); }}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {options.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="resched-date">Data</Label>
        <Input id="resched-date" type="date" min={todayKey(tz)} value={date} onChange={(e) => { setDate(e.target.value); setSlot(null); }} />
      </div>
      <div>
        <Label>Horários livres</Label>
        {slots.isLoading ? (
          <p className="mt-2 text-sm text-muted-foreground">Carregando…</p>
        ) : slots.isError ? (
          <p className="mt-2 text-sm text-destructive">{(slots.error as Error).message}</p>
        ) : (slots.data ?? []).length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Nenhum horário livre nesta data.</p>
        ) : (
          <div className="mt-2 grid grid-cols-4 gap-2">
            {(slots.data ?? []).map((s) => (
              <Button key={s.start} type="button" size="sm" variant={slot === s.start ? "default" : "outline"} onClick={() => setSlot(s.start)}>
                {zonedParts(s.start, tz).time}
              </Button>
            ))}
          </div>
        )}
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>Voltar</Button>
        <Button disabled={!slot || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Salvando…" : "Salvar novo horário"}</Button>
      </div>
    </section>
  );
}
