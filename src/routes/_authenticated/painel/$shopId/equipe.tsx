import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Clock, MailPlus, RotateCw, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { saveProfessionalSettings } from "@/features/booking/api";
import { financeAccessQuery, setFinanceAccess, setMemberActive, teamQuery, type TeamMember } from "@/features/team/api";
import { inviteBarber, resendBarberInvite } from "@/features/team/team.functions";

export const Route = createFileRoute("/_authenticated/painel/$shopId/equipe")({
  beforeLoad: ({ context, params }) => {
    if (!context.isOwner) throw redirect({ to: "/painel/$shopId/agenda", params });
  },
  head: () => ({ meta: [{ title: "Equipe — BarberPro" }, { name: "robots", content: "noindex" }] }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(teamQuery(params.shopId)),
  component: TeamPage,
});

function TeamPage() {
  const { shopId } = Route.useParams();
  const { shopMember } = Route.useRouteContext();
  const qc = useQueryClient();
  const { data: team } = useSuspenseQuery(teamQuery(shopId));
  const [inviting, setInviting] = useState(false);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["team", shopId] });
    qc.invalidateQueries({ queryKey: ["agenda-context", shopId] });
  };
  const me = team.find((m) => m.is_me);
  const barbers = team.filter((m) => m.role === "barber");

  const toggleMe = useMutation({
    mutationFn: (v: boolean) => saveProfessionalSettings(me!.id, { accepts_bookings: v }),
    onSuccess: (_d, v) => { toast.success(v ? "Você agora aparece no agendamento." : "Você não aparece mais no agendamento."); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-widest text-muted-foreground">{shopMember.barbershop.name}</p>
          <h1 className="mt-1 text-4xl font-semibold">Equipe</h1>
        </div>
        <Button onClick={() => setInviting(true)}><UserPlus className="h-4 w-4" /> Convidar barbeiro</Button>
      </div>

      {me && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-5 shadow-soft">
          <div>
            <h2 className="font-semibold">Você também atende clientes?</h2>
            <p className="text-sm text-muted-foreground">Ative para aparecer como profissional no agendamento pelo site.</p>
          </div>
          <div className="flex items-center gap-3">
            <Switch checked={me.accepts_bookings} disabled={toggleMe.isPending} onCheckedChange={(v) => toggleMe.mutate(v)} aria-label="Eu também atendo" />
            {me.accepts_bookings && (
              <Button asChild size="sm" variant="outline">
                <Link to="/painel/$shopId/horarios" params={{ shopId }} search={{ profissional: me.id }}><Clock className="h-4 w-4" /> Meus horários</Link>
              </Button>
            )}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Barbeiros</h2>
        {barbers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Nenhum barbeiro na equipe ainda. Convide sua equipe para que cada um tenha a própria agenda.
          </div>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {barbers.map((m) => <MemberRow key={m.id} shopId={shopId} m={m} onChanged={refresh} />)}
          </ul>
        )}
      </section>

      {inviting && <InviteDialog shopId={shopId} onClose={() => setInviting(false)} onDone={refresh} />}
    </div>
  );
}

function MemberRow({ shopId, m, onChanged }: { shopId: string; m: TeamMember; onChanged: () => void }) {
  const resend = useServerFn(resendBarberInvite);
  const toggle = useMutation({
    mutationFn: () => setMemberActive(m.id, !m.active),
    onSuccess: () => { toast.success(m.active ? "Barbeiro desativado. Ele não aparece mais no agendamento." : "Barbeiro reativado."); onChanged(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const resendInvite = useMutation({
    mutationFn: () => resend({ data: { shopId, membershipId: m.id, origin: window.location.origin } }),
    onSuccess: (r) => toast.success(`Convite reenviado para ${r.email}.`),
    onError: (e: Error) => toast.error(e.message),
  });
  const finance = useQuery(financeAccessQuery(shopId));
  const qc = useQueryClient();
  const hasFinance = !!finance.data?.[m.id];
  const toggleFinance = useMutation({
    mutationFn: (v: boolean) => setFinanceAccess(m.id, v),
    onSuccess: (_d, v) => { toast.success(v ? `${m.name} agora pode gerenciar o financeiro.` : `${m.name} não acessa mais o financeiro.`); qc.invalidateQueries({ queryKey: ["team-finance", shopId] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <li className="flex flex-wrap items-center gap-4 p-4">
      <div className="min-w-0 flex-1 basis-full sm:basis-0">
        <p className="font-semibold">{m.name}</p>
        <p className="truncate text-sm text-muted-foreground">{m.email}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {!m.active ? <Badge variant="secondary">Desativado</Badge> : !m.activated ? <Badge variant="outline">Convite pendente</Badge> : <Badge variant="secondary">Ativo</Badge>}
        {m.active && <Badge variant="outline">{m.accepts_bookings ? `Agenda online · ${m.slot_minutes} min` : "Fora do agendamento online"}</Badge>}
      </div>
      <div className="flex flex-wrap gap-2">
        {m.active && (
          <Button asChild size="sm" variant="outline">
            <Link to="/painel/$shopId/horarios" params={{ shopId }} search={{ profissional: m.id }}><Clock className="h-4 w-4" /> Horários</Link>
          </Button>
        )}
        {m.active && !m.activated && (
          <Button size="sm" variant="ghost" disabled={resendInvite.isPending} onClick={() => resendInvite.mutate()}><RotateCw className="h-4 w-4" /> Reenviar convite</Button>
        )}
        <Button size="sm" variant="ghost" disabled={toggle.isPending} onClick={() => toggle.mutate()}>{m.active ? "Desativar" : "Reativar"}</Button>
      </div>
      {m.active && (
        <label className="flex w-full items-center gap-3 text-sm text-muted-foreground">
          <Switch checked={hasFinance} disabled={toggleFinance.isPending || finance.isLoading} onCheckedChange={(v) => toggleFinance.mutate(v)} aria-label={`Acesso ao financeiro para ${m.name}`} />
          Pode gerenciar o financeiro da barbearia
        </label>
      )}
    </li>
  );
}

function InviteDialog({ shopId, onClose, onDone }: { shopId: string; onClose: () => void; onDone: () => void }) {
  const invite = useServerFn(inviteBarber);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const send = useMutation({
    mutationFn: () => invite({ data: { shopId, name, email, origin: window.location.origin } }),
    onSuccess: (r) => {
      toast.success(r.invited ? `Convite enviado para ${r.email}. O barbeiro vai criar a própria senha.` : r.reactivated ? "Barbeiro reativado na equipe." : `${r.email} já tinha conta e foi adicionado à equipe.`);
      onDone();
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const valid = name.trim().length >= 2 && /^\S+@\S+\.\S+$/.test(email.trim());
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Convidar barbeiro</DialogTitle>
          <DialogDescription>Ele recebe um e-mail para criar a senha e passa a ter a própria agenda, já com o horário da barbearia.</DialogDescription>
        </DialogHeader>
        <form id="invite-form" className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (valid) send.mutate(); }}>
          <div className="space-y-1.5"><Label htmlFor="inv-name">Nome</Label><Input id="inv-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} /></div>
          <div className="space-y-1.5"><Label htmlFor="inv-email">E-mail</Label><Input id="inv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={255} /></div>
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="invite-form" disabled={!valid || send.isPending}><MailPlus className="h-4 w-4" /> {send.isPending ? "Enviando…" : "Convidar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
