import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HandCoins, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDateKey, todayKey, zonedParts } from "@/features/booking/model";
import { commissionsQuery, deleteRule, financeKeys, payCommissions, rulesQuery, saveRule, shopPeopleQuery, type CommissionRow, type CommissionRule } from "../api";
import { DetailSection, Stat } from "./overview";
import { METHOD_LABEL, money, parseAmount, type PaymentMethod, type Period } from "../model";

const ANY = "__any";
const ruleText = (r: { kind: "percent" | "fixed"; value: number }) => (r.kind === "percent" ? `${String(r.value).replace(".", ",")}%` : money(r.value));

export function CommissionsTab({ shopId, period, timezone, readOnly, canManage }: { shopId: string; period: Period; timezone: string; readOnly: boolean; canManage: boolean }) {
  const list = useQuery(commissionsQuery(shopId, period));
  const people = useQuery(shopPeopleQuery(shopId));
  const [paying, setPaying] = useState<{ memberId: string; rows: CommissionRow[] } | null>(null);
  const name = (id: string) => people.data?.members.find((m) => m.id === id)?.name ?? "Profissional";

  const groups = useMemo(() => {
    const m = new Map<string, CommissionRow[]>();
    for (const c of list.data ?? []) m.set(c.membership_id, [...(m.get(c.membership_id) ?? []), c]);
    return [...m.entries()].map(([id, rows]) => ({
      id, rows,
      pending: rows.filter((r) => r.status === "pending"),
      sumPending: rows.filter((r) => r.status === "pending").reduce((s, r) => s + Number(r.amount ?? 0), 0),
      sumPaid: rows.filter((r) => r.status === "paid").reduce((s, r) => s + Number(r.amount ?? 0), 0),
    }));
  }, [list.data]);

  return (
    <div className="space-y-8">
      <div className="grid gap-x-8 border-b border-border pb-5 sm:grid-cols-3">
        <Stat label="Comissões geradas" value={groups.reduce((s, g) => s + g.sumPending + g.sumPaid, 0)} hint="No período selecionado" />
        <Stat label="Comissões pendentes" value={groups.reduce((s, g) => s + g.sumPending, 0)} hint="Aguardando repasse" />
        <Stat label="Comissões pagas" value={groups.reduce((s, g) => s + g.sumPaid, 0)} hint="Das geradas no período" />
      </div>
      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-semibold">Comissões do período</h2>
          
        </div>
        {list.isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : groups.length === 0 ? (
          <div className="border-b border-border py-12 text-center text-sm text-muted-foreground">Nenhuma comissão neste período.</div>
        ) : groups.map((g) => (
          <div key={g.id} className="overflow-hidden border-b border-border" data-commission-group={name(g.id)}>
            <div className="flex flex-wrap items-center gap-3 bg-muted/50 px-4 py-4">
              <span className="mr-auto font-semibold">{name(g.id)}</span>
              <span className="text-sm text-muted-foreground">A pagar <b className="text-foreground">{money(g.sumPending)}</b> · Pagas {money(g.sumPaid)}</span>
              {canManage && g.pending.length > 0 && (
                <Button size="sm" onClick={() => setPaying({ memberId: g.id, rows: g.pending })}><HandCoins className="h-4 w-4" /> Registrar repasse</Button>
              )}
            </div>
            <ul className="divide-y divide-border text-sm">
              {g.rows.map((c) => {
                const p = c.appointment ? zonedParts(c.appointment.starts_at, timezone) : null;
                return (
                  <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4">
                    <span className="min-w-0 flex-1">
                      {c.appointment?.service_name ?? "Atendimento"} · {c.appointment?.client_name ?? "Cliente"}
                      <span className="block text-xs text-muted-foreground">
                        {p && `${formatDateKey(p.dateKey, { day: "2-digit", month: "2-digit" })} · `}
                        Serviço {money(c.service_price ?? 0)} · pago {money(c.base_amount ?? 0)} · regra {c.rule_scope}{c.rule_kind ? ` (${ruleText({ kind: c.rule_kind, value: Number(c.rule_value) })})` : ""}
                      </span>
                    </span>
                    <Badge variant="outline" className={c.status === "paid" ? "border-transparent bg-success/15 text-success" : "border-transparent bg-primary/15 text-primary"}>{c.status === "paid" ? "Paga" : "A pagar"}</Badge>
                    <span className="w-24 text-right font-semibold tabular-nums">{money(c.amount ?? 0)}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>
      <DetailSection title="Regras de comissão"><RulesEditor shopId={shopId} readOnly={readOnly || !canManage} /></DetailSection>
      {paying && <PayoutDialog shopId={shopId} timezone={timezone} name={name(paying.memberId)} rows={paying.rows} onClose={() => setPaying(null)} />}
    </div>
  );
}

function PayoutDialog({ shopId, timezone, name, rows, onClose }: { shopId: string; timezone: string; name: string; rows: CommissionRow[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string[]>(rows.map((r) => r.id));
  const [method, setMethod] = useState<PaymentMethod>("pix");
  const [date, setDate] = useState(todayKey(timezone));
  const total = rows.filter((r) => selected.includes(r.id)).reduce((s, r) => s + Number(r.amount ?? 0), 0);
  const pay = useMutation({
    mutationFn: () => payCommissions(shopId, selected, method, date),
    onSuccess: () => { toast.success(`Repasse de ${money(total)} registrado para ${name}.`); qc.invalidateQueries({ queryKey: financeKeys.all(shopId) }); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Repasse para {name}</DialogTitle>
          <DialogDescription>Registre somente quando o pagamento ao profissional realmente acontecer. Será lançada uma despesa em "Salários e comissões".</DialogDescription>
        </DialogHeader>
        <ul className="max-h-60 space-y-1 overflow-y-auto text-sm">
          {rows.map((r) => (
            <li key={r.id}>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={selected.includes(r.id)} onChange={(e) => setSelected((s) => e.target.checked ? [...s, r.id] : s.filter((x) => x !== r.id))} />
                <span className="flex-1">{r.appointment?.service_name ?? "Atendimento"} · {r.appointment?.client_name ?? ""}</span>
                <span className="tabular-nums">{money(r.amount ?? 0)}</span>
              </label>
            </li>
          ))}
        </ul>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label>Forma de pagamento</Label>
            <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
              <SelectTrigger aria-label="Forma do repasse"><SelectValue /></SelectTrigger>
              <SelectContent>{(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => <SelectItem key={m} value={m}>{METHOD_LABEL[m]}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label htmlFor="payout-date">Data</Label><Input id="payout-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Voltar</Button>
          <Button disabled={!selected.length || pay.isPending} onClick={() => pay.mutate()}>Confirmar repasse de {money(total)}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RulesEditor({ shopId, readOnly }: { shopId: string; readOnly: boolean }) {
  const qc = useQueryClient();
  const rules = useQuery(rulesQuery(shopId));
  const people = useQuery(shopPeopleQuery(shopId));
  const [editing, setEditing] = useState<Partial<CommissionRule> | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: [...financeKeys.all(shopId), "rules"] });
  const del = useMutation({ mutationFn: deleteRule, onSuccess: () => { toast.success("Regra removida."); refresh(); }, onError: (e: Error) => toast.error(e.message) });
  const memberName = (id: string | null) => (id ? people.data?.members.find((m) => m.id === id)?.name ?? "Profissional" : "Todos os profissionais");
  const serviceName = (id: string | null) => (id ? people.data?.services.find((s) => s.id === id)?.name ?? "Serviço" : "Todos os serviços");
  const general = rules.data?.find((r) => !r.membership_id && !r.service_id);
  const specific = (rules.data ?? []).filter((r) => r.membership_id || r.service_id);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold">Regras de comissão</h2>
          <p className="text-sm text-muted-foreground">Prioridade: barbeiro + serviço › serviço › barbeiro › geral. Alterar regras não muda comissões já geradas.</p>
        </div>
        {!readOnly && <Button variant="outline" onClick={() => setEditing({ kind: "percent", membership_id: null, service_id: null })}><Plus className="h-4 w-4" /> Nova regra</Button>}
      </div>
      <ul className="divide-y divide-border border-y border-border text-sm" aria-label="Regras de comissão">
        <li className="flex items-center gap-3 px-4 py-3">
          <span className="flex-1"><b>Regra geral</b><span className="block text-xs text-muted-foreground">Vale quando nenhuma regra específica se aplica</span></span>
          <span className="font-semibold">{general ? ruleText(general) : "Não definida (0)"}</span>
          {!readOnly && <Button size="sm" variant="ghost" onClick={() => setEditing(general ?? { kind: "percent", membership_id: null, service_id: null })}>Editar</Button>}
        </li>
        {specific.map((r) => (
          <li key={r.id} className="flex items-center gap-3 px-4 py-3">
            <span className="flex-1">{memberName(r.membership_id)} · {serviceName(r.service_id)}</span>
            <span className="font-semibold">{ruleText(r)}</span>
            {!readOnly && <>
              <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>Editar</Button>
              <Button size="icon" variant="ghost" aria-label="Remover regra" onClick={() => del.mutate(r.id)}><Trash2 className="h-4 w-4" /></Button>
            </>}
          </li>
        ))}
      </ul>
      {editing && people.data && <RuleDialog shopId={shopId} rule={editing} people={people.data} onClose={() => setEditing(null)} onSaved={refresh} />}
    </section>
  );
}

function RuleDialog({ shopId, rule, people, onClose, onSaved }: {
  shopId: string; rule: Partial<CommissionRule>; people: { members: { id: string; name: string }[]; services: { id: string; name: string }[] }; onClose: () => void; onSaved: () => void;
}) {
  const [member, setMember] = useState(rule.membership_id ?? ANY);
  const [service, setService] = useState(rule.service_id ?? ANY);
  const [kind, setKind] = useState<"percent" | "fixed">(rule.kind ?? "percent");
  const [value, setValue] = useState(rule.value != null ? String(rule.value).replace(".", ",") : "");
  const parsed = value.trim() === "0" ? 0 : parseAmount(value);
  const valid = parsed !== null && (kind === "fixed" || parsed <= 100);
  const save = useMutation({
    mutationFn: () => {
      if (parsed === null) throw new Error("Valor inválido.");
      return saveRule(shopId, { id: rule.id, membership_id: member === ANY ? null : member, service_id: service === ANY ? null : service, kind, value: parsed });
    },
    onSuccess: () => { toast.success("Regra salva. Vale para os próximos pagamentos."); onSaved(); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{rule.id ? "Editar regra" : "Nova regra de comissão"}</DialogTitle><DialogDescription>Comissões já geradas não são alteradas.</DialogDescription></DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label>Profissional</Label>
              <Select value={member} onValueChange={setMember}><SelectTrigger aria-label="Profissional da regra"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value={ANY}>Todos</SelectItem>{people.members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="space-y-1.5"><Label>Serviço</Label>
              <Select value={service} onValueChange={setService}><SelectTrigger aria-label="Serviço da regra"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value={ANY}>Todos</SelectItem>{people.services.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label>Tipo</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as "percent" | "fixed")}><SelectTrigger aria-label="Tipo de comissão"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="percent">Percentual (%)</SelectItem><SelectItem value="fixed">Valor fixo (R$)</SelectItem></SelectContent></Select>
            </div>
            <div className="space-y-1.5"><Label htmlFor="rule-value">{kind === "percent" ? "Percentual" : "Valor (R$)"}</Label>
              <Input id="rule-value" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder={kind === "percent" ? "40" : "15,00"} />
              {value && !valid && <p className="text-xs text-destructive">{kind === "percent" ? "De 0 a 100." : "Valor inválido."}</p>}
            </div>
          </div>
        </div>
        <DialogFooter><Button variant="ghost" onClick={onClose}>Voltar</Button><Button disabled={!valid || save.isPending} onClick={() => save.mutate()}>Salvar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
