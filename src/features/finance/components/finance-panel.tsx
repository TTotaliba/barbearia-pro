import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownCircle, ArrowUpCircle, CalendarClock, ChevronLeft, ChevronRight, Hourglass, Link2, Pencil, Plus, Scale, Search, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { FinanceOverview } from "./overview";
import { CommissionsTab } from "./commissions-tab";
import { ReportsTab } from "./reports-tab";
import { formatDateKey, todayKey, zonedParts } from "@/features/booking/model";
import {
  cancelEntry, categoriesQuery, createEntry, entriesQuery, financeKeys, linkableAppointmentsQuery, updateEntry,
  type EntryInput, type FinanceCategory, type FinanceEntry,
} from "../api";
import {
  amountInput, METHOD_LABEL, money, parseAmount, periodLabel, periodRange, shiftAnchor, STATUS_LABEL, summarize, TYPE_LABEL,
  type EntryStatus, type EntryType, type PaymentMethod, type PeriodMode,
} from "../model";

const MODES: { value: PeriodMode; label: string }[] = [
  { value: "day", label: "Dia" }, { value: "week", label: "Semana" }, { value: "month", label: "Mês" }, { value: "year", label: "Ano" },
  { value: "custom", label: "Período" }, { value: "all", label: "Tudo" },
];

export function FinancePanel({ shopId, timezone, readOnly, canManageCommissions = false }: { shopId: string; timezone: string; readOnly: boolean; canManageCommissions?: boolean }) {
  const today = todayKey(timezone);
  const [mode, setMode] = useState<PeriodMode>("month");
  const [anchor, setAnchor] = useState(today);
  const [custom, setCustom] = useState({ from: today.slice(0, 8) + "01", to: today });
  const [typeFilter, setTypeFilter] = useState<"all" | EntryType>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | EntryStatus>("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"overview" | "entries" | "commissions" | "reports">("overview");
  const [editing, setEditing] = useState<FinanceEntry | { new: EntryType } | null>(null);
  const [cancelling, setCancelling] = useState<FinanceEntry | null>(null);
  const qc = useQueryClient();

  const period = periodRange(mode, anchor, custom);
  const entries = useQuery(entriesQuery(shopId, period));
  const categories = useQuery(categoriesQuery(shopId));
  const catName = (id: string | null) => categories.data?.find((c) => c.id === id)?.name ?? "Sem categoria";

  const summary = useMemo(() => summarize(entries.data ?? []), [entries.data]);
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (entries.data ?? []).filter((e) =>
      (typeFilter === "all" || e.type === typeFilter) &&
      (statusFilter === "all" || e.status === statusFilter) &&
      (categoryFilter === "all" || (categoryFilter === "none" ? e.category_id === null : e.category_id === categoryFilter)) &&
      (!term || e.description.toLowerCase().includes(term) || catName(e.category_id).toLowerCase().includes(term)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries.data, typeFilter, statusFilter, categoryFilter, q, categories.data]);

  const refresh = () => qc.invalidateQueries({ queryKey: financeKeys.all(shopId) });
  const cancel = useMutation({
    mutationFn: (id: string) => cancelEntry(id),
    onSuccess: () => { toast.success("Lançamento cancelado."); setCancelling(null); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="finance-panel min-w-0 space-y-6">
      {!readOnly && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={() => setEditing({ new: "income" })}><Plus className="h-4 w-4" /> Nova receita</Button>
          <Button variant="outline" onClick={() => setEditing({ new: "expense" })}><Plus className="h-4 w-4" /> Nova despesa</Button>
        </div>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex max-w-full overflow-x-auto rounded-md bg-muted p-1" role="tablist" aria-label="Período">
            {MODES.map((m) => (
              <Button type="button" variant="ghost" size="sm" key={m.value} role="tab" aria-selected={mode === m.value} onClick={() => setMode(m.value)}
                className={cn("rounded-md px-3 py-1.5 text-sm transition-colors", mode === m.value ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                {m.label}
              </Button>
            ))}
          </div>
          {(mode === "day" || mode === "week" || mode === "month" || mode === "year") && (
            <div className="flex items-center gap-1">
              <Button size="icon" variant="ghost" aria-label="Período anterior" onClick={() => setAnchor(shiftAnchor(mode, anchor, -1))}><ChevronLeft className="h-4 w-4" /></Button>
              <span className="min-w-40 text-center text-sm font-medium">{cap(periodLabel(mode, period))}</span>
              <Button size="icon" variant="ghost" aria-label="Próximo período" onClick={() => setAnchor(shiftAnchor(mode, anchor, 1))}><ChevronRight className="h-4 w-4" /></Button>
              {anchor !== today && <Button size="sm" variant="ghost" onClick={() => setAnchor(today)}>Hoje</Button>}
            </div>
          )}
          {mode === "custom" && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Input type="date" aria-label="Data inicial" className="w-auto" value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
              <span className="text-muted-foreground">até</span>
              <Input type="date" aria-label="Data final" className="w-auto" value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
            </div>
          )}
        </div>
      </section>

      <div className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border" role="tablist" aria-label="Seções do financeiro">
        {([["overview", "Visão geral"], ["entries", "Lançamentos"], ["commissions", "Comissões"], ["reports", "Relatórios"]] as const).map(([v, l]) => (
          <Button variant="ghost" key={v} role="tab" aria-selected={tab === v} onClick={() => setTab(v)}
            className={cn("-mb-px h-12 shrink-0 rounded-none whitespace-nowrap border-b-2 px-4 py-2 text-sm transition-colors hover:bg-transparent", tab === v ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{l}</Button>
        ))}
      </div>

      {tab === "overview" && <FinanceOverview shopId={shopId} mode={mode} anchor={anchor} period={period} onEntries={() => setTab("entries")} />}
      {tab === "commissions" && <CommissionsTab shopId={shopId} period={period} timezone={timezone} readOnly={readOnly} canManage={canManageCommissions} />}
      {tab === "reports" && <ReportsTab shopId={shopId} period={period} label={cap(periodLabel(mode, period))} timezone={timezone} />}
      {tab === "entries" && (<>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Receitas" value={summary.income} icon={<ArrowUpCircle className="h-5 w-5 text-success" />} hint="Recebidas no período" />
        <Kpi label="Despesas" value={summary.expense} icon={<ArrowDownCircle className="h-5 w-5 text-destructive" />} hint="Pagas no período" />
        <Kpi label="Resultado" value={summary.balance} icon={<Scale className="h-5 w-5 text-primary" />} hint="Receitas − despesas" emphasis={summary.balance < 0 ? "neg" : "pos"} />
        <Kpi label="Pendentes" value={summary.pendingIncome + summary.pendingExpense} icon={<Hourglass className="h-5 w-5 text-primary" />}
          hint={`A receber ${money(summary.pendingIncome)} · A pagar ${money(summary.pendingExpense)}`} />
      </div>
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-xl font-semibold">Lançamentos</h2>
          <div className="relative min-w-0 w-full basis-full sm:w-auto sm:basis-auto">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="w-full pl-9 sm:w-56" aria-label="Buscar lançamentos" placeholder="Buscar lançamentos" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as typeof typeFilter)}>
            <SelectTrigger className="w-36" aria-label="Filtrar por tipo"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os tipos</SelectItem>
              <SelectItem value="income">Receitas</SelectItem>
              <SelectItem value="expense">Despesas</SelectItem>
            </SelectContent>
          </Select>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-44" aria-label="Filtrar por categoria"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todas as categorias</SelectItem><SelectItem value="none">Sem categoria</SelectItem>{categories.data?.map((c) => <SelectItem key={c.id} value={c.id}>{c.name} · {TYPE_LABEL[c.type]}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
            <SelectTrigger className="w-40" aria-label="Filtrar por situação"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as situações</SelectItem>
              <SelectItem value="paid">Pagos</SelectItem>
              <SelectItem value="pending">Pendentes</SelectItem>
              <SelectItem value="cancelled">Cancelados</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {entries.isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : entries.error ? (
          <p className="text-sm text-destructive">Não foi possível carregar os lançamentos.</p>
        ) : rows.length === 0 ? (
          <div className="border-y border-border py-12 text-center text-sm text-muted-foreground">Nenhum lançamento neste período.</div>
        ) : (
          <ul className="divide-y divide-border border-y border-border" aria-label="Lançamentos">
            {rows.map((e) => (
              <li key={e.id} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 py-4 sm:gap-x-4", e.status === "cancelled" && "opacity-60")}>
                <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", e.type === "income" ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive")}>
                  {e.type === "income" ? <ArrowUpCircle className="h-5 w-5" /> : <ArrowDownCircle className="h-5 w-5" />}
                </span>
                <span className="min-w-0 flex-1 basis-40">
                  <span className={cn("block break-words font-medium", e.status === "cancelled" && "line-through")}>{e.description}</span>
                  <span className="block text-xs text-muted-foreground">
                    {formatDateKey(e.entry_date, { day: "2-digit", month: "2-digit", year: "numeric" })} · {catName(e.category_id)}
                    {e.payment_method && ` · ${METHOD_LABEL[e.payment_method]}`}
                    {e.appointment_id && <> · <Link2 className="inline h-3 w-3" /> Agendamento</>}
                  </span>
                </span>
                <EntryStatusBadge status={e.status} />
                <span className={cn("w-28 text-right font-semibold tabular-nums", e.type === "income" ? "text-success" : "text-destructive")}>
                  {e.type === "income" ? "+" : "−"} {money(e.amount)}
                </span>
                {!readOnly && (
                  <span className="flex gap-1">
                    <Button size="icon" variant="ghost" aria-label="Editar lançamento" disabled={e.status === "cancelled"} onClick={() => setEditing(e)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label="Cancelar lançamento" disabled={e.status === "cancelled"} onClick={() => setCancelling(e)}><XCircle className="h-4 w-4" /></Button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      </>)}

      {editing && categories.data && (
        <EntryDialog shopId={shopId} timezone={timezone} categories={categories.data}
          entry={"new" in editing ? null : editing} initialType={"new" in editing ? editing.new : editing.type}
          onClose={() => setEditing(null)} onSaved={refresh} />
      )}

      <AlertDialog open={!!cancelling} onOpenChange={(o) => !o && setCancelling(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar lançamento?</AlertDialogTitle>
            <AlertDialogDescription>
              "{cancelling?.description}" ({cancelling && money(cancelling.amount)}) deixa de contar nos totais. O registro continua no histórico.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={(ev) => { ev.preventDefault(); if (cancelling) cancel.mutate(cancelling.id); }} disabled={cancel.isPending}>
              Cancelar lançamento
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function Kpi({ label, value, icon, hint, emphasis }: { label: string; value: number; icon: React.ReactNode; hint: string; emphasis?: "pos" | "neg" }) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-card p-5" data-kpi={label}>
      <div className="flex items-center justify-between text-sm text-muted-foreground">{label}{icon}</div>
      <p className={cn("mt-2 font-display text-3xl font-light tabular-nums", emphasis === "neg" && "text-destructive")}>{money(value)}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function EntryStatusBadge({ status }: { status: EntryStatus }) {
  const cls = status === "paid" ? "bg-success/15 text-success" : status === "pending" ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground";
  return <Badge variant="outline" className={cn("border-transparent", cls)}>{STATUS_LABEL[status]}</Badge>;
}

const NONE = "__none";

function EntryDialog({ shopId, timezone, categories, entry, initialType, onClose, onSaved }: {
  shopId: string; timezone: string; categories: FinanceCategory[]; entry: FinanceEntry | null; initialType: EntryType;
  onClose: () => void; onSaved: () => void;
}) {
  const [type, setType] = useState<EntryType>(initialType);
  const [description, setDescription] = useState(entry?.description ?? "");
  const [amount, setAmount] = useState(entry ? amountInput(entry.amount) : "");
  const [categoryId, setCategoryId] = useState<string>(entry?.category_id ?? NONE);
  const [date, setDate] = useState(entry?.entry_date ?? todayKey(timezone));
  const [method, setMethod] = useState<string>(entry?.payment_method ?? NONE);
  const [status, setStatus] = useState<"paid" | "pending">(entry?.status === "pending" ? "pending" : entry ? "paid" : "paid");
  const [appointmentId, setAppointmentId] = useState<string>(entry?.appointment_id ?? NONE);
  const [notes, setNotes] = useState(entry?.notes ?? "");
  const linkable = useQuery({ ...linkableAppointmentsQuery(shopId), enabled: type === "income" });

  const typeCategories = categories.filter((c) => c.type === type && (c.active || c.id === entry?.category_id));
  const appts = (linkable.data?.appointments ?? []).filter((a) => a.id === entry?.appointment_id || !linkable.data?.linkedIds.includes(a.id));
  const parsed = parseAmount(amount);
  const needsMethod = status === "paid" && method === NONE;
  const valid = description.trim().length > 0 && parsed !== null && !!date && !needsMethod;

  function changeType(t: EntryType) {
    setType(t);
    setCategoryId(NONE);
    if (t === "expense") setAppointmentId(NONE);
  }
  function pickAppointment(id: string) {
    setAppointmentId(id);
    const a = appts.find((x) => x.id === id);
    if (!a) return;
    setDescription([a.service_name, a.client_name].filter(Boolean).join(" — ") || "Atendimento");
    setAmount(amountInput(a.price_cents / 100));
    setDate(zonedParts(a.starts_at, timezone).dateKey);
    const svc = categories.find((c) => c.type === "income" && c.name === "Serviços");
    if (svc && categoryId === NONE) setCategoryId(svc.id);
  }

  const save = useMutation({
    mutationFn: () => {
      if (parsed === null) throw new Error("Informe um valor válido.");
      const input: EntryInput = {
        type, description: description.trim(), amount: parsed, entry_date: date, status,
        category_id: categoryId === NONE ? null : categoryId,
        payment_method: method === NONE ? null : (method as PaymentMethod),
        appointment_id: type === "income" && appointmentId !== NONE ? appointmentId : null,
        notes: notes.trim() || null,
      };
      return entry ? updateEntry(entry.id, input) : createEntry(shopId, input);
    },
    onSuccess: () => { toast.success(entry ? "Lançamento atualizado." : `${TYPE_LABEL[type]} registrada.`); onSaved(); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{entry ? "Editar lançamento" : `Nova ${TYPE_LABEL[type].toLowerCase()}`}</DialogTitle>
          <DialogDescription>Registre apenas valores já combinados ou recebidos presencialmente.</DialogDescription>
        </DialogHeader>
        <form id="entry-form" className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }}>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo">
            {(["income", "expense"] as const).map((t) => (
              <Button variant="ghost" type="button" key={t} role="radio" aria-checked={type === t} onClick={() => changeType(t)}
                className={cn("rounded-lg border px-3 py-2 text-sm font-medium transition-colors", type === t ? (t === "income" ? "border-success bg-success/10 text-success" : "border-destructive bg-destructive/10 text-destructive") : "border-border text-muted-foreground")}>
                {TYPE_LABEL[t]}
              </Button>
            ))}
          </div>

          {type === "income" && (
            <div className="space-y-1.5">
              <Label>Vincular a um agendamento (opcional)</Label>
              <Select value={appointmentId} onValueChange={pickAppointment}>
                <SelectTrigger aria-label="Agendamento"><SelectValue placeholder="Nenhum" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Nenhum</SelectItem>
                  {appts.map((a) => {
                    const p = zonedParts(a.starts_at, timezone);
                    return (
                      <SelectItem key={a.id} value={a.id}>
                        {formatDateKey(p.dateKey, { day: "2-digit", month: "2-digit" })} {p.time} · {a.service_name ?? "Serviço"} · {a.client_name ?? "Cliente"}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              <p className="flex items-center gap-1 text-xs text-muted-foreground"><CalendarClock className="h-3 w-3" /> Agendamentos que já têm receita não aparecem aqui.</p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="fin-desc">Descrição</Label>
            <Input id="fin-desc" value={description} maxLength={200} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="fin-amount">Valor (R$)</Label>
              <Input id="fin-amount" inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!amount && parsed === null} />
              {!!amount && parsed === null && <p className="text-xs text-destructive">Informe um valor válido, ex.: 45,90</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fin-date">Data</Label>
              <Input id="fin-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Categoria</Label>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger aria-label="Categoria"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Sem categoria</SelectItem>
                {typeCategories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Situação</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as "paid" | "pending")}>
                <SelectTrigger aria-label="Situação"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="paid">{type === "income" ? "Recebido" : "Pago"}</SelectItem>
                  <SelectItem value="pending">Pendente</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Forma de pagamento</Label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger aria-label="Forma de pagamento"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Não informada</SelectItem>
                  {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => <SelectItem key={m} value={m}>{METHOD_LABEL[m]}</SelectItem>)}
                </SelectContent>
              </Select>
              {needsMethod && <p className="text-xs text-destructive">Informe a forma de pagamento.</p>}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fin-notes">Observações (opcional)</Label>
            <Textarea id="fin-notes" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Voltar</Button>
          <Button type="submit" form="entry-form" disabled={!valid || save.isPending}>{save.isPending ? "Salvando…" : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
