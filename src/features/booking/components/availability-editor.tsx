import { useState } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { CalendarPlus, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { WEEKDAYS } from "@/features/site/model";
import {
  addOverride, addTimeOff, availabilityQuery, deleteOverride, deleteTimeOff, saveProfessionalSettings, saveWeeklySchedule,
  type WeekdayInput,
} from "../api";
import { addDaysKey, formatDateKey, todayKey, zonedParts, zonedTimeToUtc } from "../model";
import { validateWeekday } from "../schedule";

export const SLOT_OPTIONS = [10, 15, 20, 30, 40, 45, 60, 90, 120];
const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : "");

function Card({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
      <h2 className="text-lg font-semibold">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function AvailabilityEditor({ shopId, membershipId, tz, name }: { shopId: string; membershipId: string; tz: string; name: string }) {
  const qc = useQueryClient();
  const { data } = useSuspenseQuery(availabilityQuery(shopId, membershipId, tz));
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["availability", membershipId] });
    qc.invalidateQueries({ queryKey: ["free-slots"] });
    qc.invalidateQueries({ queryKey: ["agenda-context", shopId] });
    qc.invalidateQueries({ queryKey: ["time-off", shopId] });
  };

  return (
    <div className="space-y-6">
      <BookingSettings key={`s-${membershipId}`} membershipId={membershipId} name={name} settings={data.settings} onSaved={refresh} />
      <WeeklySchedule key={`w-${membershipId}-${data.weekly.map((w) => w.id + w.start_time + w.end_time + w.break_start).join()}`} shopId={shopId} membershipId={membershipId} weekly={data.weekly} onSaved={refresh} />
      <TimeOffCard shopId={shopId} membershipId={membershipId} tz={tz} rows={data.timeOff} onSaved={refresh} />
      <OverridesCard shopId={shopId} membershipId={membershipId} tz={tz} rows={data.overrides} onSaved={refresh} />
    </div>
  );
}

function BookingSettings({ membershipId, name, settings, onSaved }: { membershipId: string; name: string; settings: { slot_minutes: number; accepts_bookings: boolean } | null; onSaved: () => void }) {
  const save = useMutation({
    mutationFn: (patch: { slot_minutes?: number; accepts_bookings?: boolean }) => saveProfessionalSettings(membershipId, patch),
    onSuccess: () => { toast.success("Configuração salva."); onSaved(); },
    onError: (e: Error) => toast.error(e.message),
  });
  if (!settings) return null;
  return (
    <Card title="Agendamento online" description={`Como ${name} aparece para os clientes no site.`}>
      <div className="flex flex-wrap items-center gap-6">
        <label className="flex items-center gap-3 text-sm">
          <Switch checked={settings.accepts_bookings} disabled={save.isPending} onCheckedChange={(v) => save.mutate({ accepts_bookings: v })} aria-label="Aceitar agendamentos pelo site" />
          {settings.accepts_bookings ? "Recebendo agendamentos pelo site" : "Não aparece no agendamento do site"}
        </label>
        <div className="flex items-center gap-3 text-sm">
          <Label htmlFor="slot-minutes">Intervalo entre horários</Label>
          <Select value={String(settings.slot_minutes)} onValueChange={(v) => save.mutate({ slot_minutes: Number(v) })}>
            <SelectTrigger id="slot-minutes" className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(SLOT_OPTIONS.includes(settings.slot_minutes) ? SLOT_OPTIONS : [...SLOT_OPTIONS, settings.slot_minutes].sort((a, b) => a - b)).map((m) => (
                <SelectItem key={m} value={String(m)}>{m} min</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Os horários oferecidos seguem este intervalo, independentemente do serviço escolhido.</p>
    </Card>
  );
}

function WeeklySchedule({ shopId, membershipId, weekly, onSaved }: { shopId: string; membershipId: string; weekly: { weekday: number; start_time: string; end_time: string; break_start: string | null; break_end: string | null }[]; onSaved: () => void }) {
  const [days, setDays] = useState<WeekdayInput[]>(() =>
    [1, 2, 3, 4, 5, 6, 0].map((wd) => {
      const r = weekly.find((w) => w.weekday === wd);
      return {
        weekday: wd,
        works: !!r,
        start: hhmm(r?.start_time) || "09:00",
        end: hhmm(r?.end_time) || "18:00",
        hasBreak: !!r?.break_start,
        breakStart: hhmm(r?.break_start) || "12:00",
        breakEnd: hhmm(r?.break_end) || "13:00",
      };
    }),
  );
  const errors = days.map(validateWeekday);
  const set = (wd: number, patch: Partial<WeekdayInput>) => setDays((ds) => ds.map((d) => (d.weekday === wd ? { ...d, ...patch } : d)));
  const save = useMutation({
    mutationFn: () => saveWeeklySchedule(shopId, membershipId, days),
    onSuccess: () => { toast.success("Horário semanal salvo."); onSaved(); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card title="Horário semanal" description="Dias de trabalho, início, encerramento e pausa (ex.: almoço). Dias desmarcados são folga.">
      <div className="divide-y divide-border">
        {days.map((d, i) => (
          <div key={d.weekday} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3" data-weekday={d.weekday}>
            <label className="flex w-36 items-center gap-2 text-sm font-medium">
              <Switch checked={d.works} onCheckedChange={(v) => set(d.weekday, { works: v })} aria-label={`Trabalha ${WEEKDAYS[d.weekday]}`} />
              {WEEKDAYS[d.weekday]}
            </label>
            {d.works ? (
              <>
                <div className="flex items-center gap-2 text-sm">
                  <Input type="time" aria-label={`Início ${WEEKDAYS[d.weekday]}`} className="w-28" value={d.start} onChange={(e) => set(d.weekday, { start: e.target.value })} />
                  às
                  <Input type="time" aria-label={`Fim ${WEEKDAYS[d.weekday]}`} className="w-28" value={d.end} onChange={(e) => set(d.weekday, { end: e.target.value })} />
                </div>
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Checkbox checked={d.hasBreak} onCheckedChange={(v) => set(d.weekday, { hasBreak: !!v })} /> Pausa
                </label>
                {d.hasBreak && (
                  <div className="flex items-center gap-2 text-sm">
                    <Input type="time" aria-label={`Início da pausa ${WEEKDAYS[d.weekday]}`} className="w-28" value={d.breakStart} onChange={(e) => set(d.weekday, { breakStart: e.target.value })} />
                    às
                    <Input type="time" aria-label={`Fim da pausa ${WEEKDAYS[d.weekday]}`} className="w-28" value={d.breakEnd} onChange={(e) => set(d.weekday, { breakEnd: e.target.value })} />
                  </div>
                )}
                {errors[i] && <p className="w-full text-xs text-destructive">{errors[i]}</p>}
              </>
            ) : (
              <span className="text-sm text-muted-foreground">Folga</span>
            )}
          </div>
        ))}
      </div>
      <Button className="mt-4" disabled={save.isPending || errors.some(Boolean)} onClick={() => save.mutate()}>
        <Save className="h-4 w-4" /> {save.isPending ? "Salvando…" : "Salvar horário semanal"}
      </Button>
    </Card>
  );
}

function TimeOffCard({ shopId, membershipId, tz, rows, onSaved }: { shopId: string; membershipId: string; tz: string; rows: { id: string; starts_at: string; ends_at: string; reason: string | null }[]; onSaved: () => void }) {
  const today = todayKey(tz);
  const [kind, setKind] = useState<"days" | "hours">("hours");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [start, setStart] = useState("12:00");
  const [end, setEnd] = useState("13:00");
  const [reason, setReason] = useState("");
  const invalid = kind === "days" ? !from || !to || to < from : !from || end <= start;
  const add = useMutation({
    mutationFn: () => {
      const s = kind === "days" ? zonedTimeToUtc(from, "00:00", tz) : zonedTimeToUtc(from, start, tz);
      const e = kind === "days" ? zonedTimeToUtc(addDaysKey(to, 1), "00:00", tz) : zonedTimeToUtc(from, end, tz);
      return addTimeOff(shopId, membershipId, s.toISOString(), e.toISOString(), reason);
    },
    onSuccess: () => { toast.success(kind === "days" ? "Folga registrada." : "Horário bloqueado."); setReason(""); onSaved(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({ mutationFn: deleteTimeOff, onSuccess: () => { toast.success("Bloqueio removido."); onSaved(); }, onError: (e: Error) => toast.error(e.message) });

  const describe = (r: { starts_at: string; ends_at: string }) => {
    const s = zonedParts(r.starts_at, tz);
    const e = zonedParts(r.ends_at, tz);
    if (s.time === "00:00" && e.time === "00:00") {
      const last = addDaysKey(e.dateKey, -1);
      return last === s.dateKey ? `Folga · ${formatDateKey(s.dateKey)}` : `Folga · ${formatDateKey(s.dateKey, { day: "numeric", month: "short" })} a ${formatDateKey(last, { day: "numeric", month: "short" })}`;
    }
    return `${formatDateKey(s.dateKey)} · ${s.time}–${e.dateKey === s.dateKey ? e.time : `${formatDateKey(e.dateKey, { day: "numeric", month: "short" })} ${e.time}`}`;
  };

  return (
    <Card title="Folgas e bloqueios" description="Dias de folga ou horários específicos em que você não atende. Agendamentos já marcados não são afetados.">
      <div className="flex flex-wrap items-end gap-3 rounded-lg bg-muted/50 p-3">
        <div className="space-y-1.5">
          <Label>Tipo</Label>
          <Select value={kind} onValueChange={(v) => setKind(v as "days" | "hours")}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="hours">Bloquear horário</SelectItem>
              <SelectItem value="days">Folga (dia inteiro)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="to-from">{kind === "days" ? "De" : "Data"}</Label>
          <Input id="to-from" type="date" min={today} value={from} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value); }} className="w-40" />
        </div>
        {kind === "days" ? (
          <div className="space-y-1.5">
            <Label htmlFor="to-to">Até</Label>
            <Input id="to-to" type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
          </div>
        ) : (
          <>
            <div className="space-y-1.5"><Label htmlFor="to-start">Das</Label><Input id="to-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} className="w-28" /></div>
            <div className="space-y-1.5"><Label htmlFor="to-end">Até</Label><Input id="to-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} className="w-28" /></div>
          </>
        )}
        <div className="min-w-40 flex-1 space-y-1.5">
          <Label htmlFor="to-reason">Motivo (opcional)</Label>
          <Input id="to-reason" maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: consulta médica" />
        </div>
        <Button disabled={invalid || add.isPending} onClick={() => add.mutate()}><Plus className="h-4 w-4" /> Adicionar</Button>
      </div>
      <ul className="mt-3 divide-y divide-border">
        {rows.length === 0 && <li className="py-3 text-sm text-muted-foreground">Nenhuma folga ou bloqueio futuro.</li>}
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <span className="first-letter:uppercase">{describe(r)}{r.reason ? <span className="text-muted-foreground"> · {r.reason}</span> : null}</span>
            <Button size="icon" variant="ghost" aria-label="Remover bloqueio" onClick={() => remove.mutate(r.id)}><Trash2 className="h-4 w-4" /></Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function OverridesCard({ shopId, membershipId, tz, rows, onSaved }: { shopId: string; membershipId: string; tz: string; rows: { id: string; date: string; start_time: string; end_time: string; note: string | null }[]; onSaved: () => void }) {
  const today = todayKey(tz);
  const [date, setDate] = useState(today);
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("13:00");
  const [note, setNote] = useState("");
  const add = useMutation({
    mutationFn: () => addOverride(shopId, membershipId, date, start, end, note),
    onSuccess: () => { toast.success("Disponibilidade excepcional adicionada."); setNote(""); onSaved(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({ mutationFn: deleteOverride, onSuccess: () => { toast.success("Removido."); onSaved(); }, onError: (e: Error) => toast.error(e.message) });

  return (
    <Card title="Disponibilidade excepcional" description="Horários especiais em uma data (ex.: atender num domingo ou em horário diferente). Nessa data, substituem o horário semanal.">
      <div className="flex flex-wrap items-end gap-3 rounded-lg bg-muted/50 p-3">
        <div className="space-y-1.5"><Label htmlFor="ov-date">Data</Label><Input id="ov-date" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className="w-40" /></div>
        <div className="space-y-1.5"><Label htmlFor="ov-start">Das</Label><Input id="ov-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} className="w-28" /></div>
        <div className="space-y-1.5"><Label htmlFor="ov-end">Até</Label><Input id="ov-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} className="w-28" /></div>
        <div className="min-w-40 flex-1 space-y-1.5"><Label htmlFor="ov-note">Observação (opcional)</Label><Input id="ov-note" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: plantão de feriado" /></div>
        <Button disabled={!date || end <= start || add.isPending} onClick={() => add.mutate()}><CalendarPlus className="h-4 w-4" /> Adicionar</Button>
      </div>
      <ul className="mt-3 divide-y divide-border">
        {rows.length === 0 && <li className="py-3 text-sm text-muted-foreground">Nenhuma disponibilidade excepcional futura.</li>}
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <span className="first-letter:uppercase">{formatDateKey(r.date)} · {hhmm(r.start_time)}–{hhmm(r.end_time)}{r.note ? <span className="text-muted-foreground"> · {r.note}</span> : null}</span>
            <Button size="icon" variant="ghost" aria-label="Remover disponibilidade" onClick={() => remove.mutate(r.id)}><Trash2 className="h-4 w-4" /></Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
