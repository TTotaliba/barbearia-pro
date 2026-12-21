import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { suggestAgendaAdjustments } from "@/lib/agenda-assistant.functions";
import { agendaAssistantSchema } from "../agenda-assistant";
import { addDaysKey, formatDateKey } from "../model";

export function AgendaAssistant({ shopId, today }: { shopId: string; today: string }) {
  const [open, setOpen] = useState(false);
  const [challenge, setChallenge] = useState("");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(addDaysKey(today, 6));
  const [validationError, setValidationError] = useState("");
  const suggest = useServerFn(suggestAgendaAdjustments);
  const mutation = useMutation({ mutationFn: suggest, retry: false });
  const result = mutation.data;

  return <section className="rounded-xl border border-border bg-card p-4 shadow-soft" aria-label="Assistente de agenda">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 shrink-0 text-accent" /> Sugestões de agenda com IA</h2>
        <p className="mt-1 text-sm text-muted-foreground">Descreva um desafio e receba sugestões com base nos horários reais da sua equipe.</p>
      </div>
      <Button variant="outline" size="sm" aria-expanded={open} aria-controls="agenda-assistant-form" onClick={() => setOpen(!open)} disabled={mutation.isPending}>
        {open ? "Recolher" : "Analisar agenda"}
      </Button>
    </div>
    {open && <div id="agenda-assistant-form" className="mt-5 space-y-4 border-t border-border pt-5">
      <form className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        if (mutation.isPending) return;
        const parsed = agendaAssistantSchema.safeParse({ shopId, challenge, from, to });
        if (!parsed.success) { setValidationError(parsed.error.issues[0]?.message ?? "Confira os campos."); return; }
        setValidationError("");
        mutation.mutate({ data: parsed.data });
      }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="analysis-from">Início da análise</Label><input id="analysis-from" type="date" required value={from} disabled={mutation.isPending} onChange={(event) => setFrom(event.target.value)} className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm" /></div>
          <div className="space-y-2"><Label htmlFor="analysis-to">Fim da análise</Label><input id="analysis-to" type="date" required value={to} disabled={mutation.isPending} onChange={(event) => setTo(event.target.value)} className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm" /></div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="agenda-challenge">Qual é o desafio da agenda?</Label>
          <Textarea id="agenda-challenge" required minLength={10} maxLength={1500} rows={4} value={challenge} disabled={mutation.isPending} onChange={(event) => setChallenge(event.target.value)} placeholder="Ex.: Quero distribuir melhor os atendimentos e aproveitar os horários livres nesta semana." aria-describedby="agenda-ai-privacy" />
          <p id="agenda-ai-privacy" className="text-xs text-muted-foreground">Período de até 7 dias. Ao gerar, seu texto e os horários serão enviados à IA. Não inclua nomes, telefones ou informações pessoais de clientes. A equipe é identificada como P1, P2 etc.; dados de clientes e financeiros não são enviados pela agenda.</p>
        </div>
        {validationError && <p role="alert" className="text-sm text-destructive">{validationError}</p>}
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? <><Loader2 className="h-4 w-4 animate-spin" /> Analisando agenda…</> : <><Sparkles className="h-4 w-4" /> Gerar sugestões</>}
        </Button>
        {mutation.isPending && <p role="status" className="text-sm text-muted-foreground">Conferindo horários e preparando sugestões. Aguarde a conclusão antes de iniciar outra análise.</p>}
      </form>
      {mutation.isError && <p role="alert" className="text-sm text-destructive">{mutation.error instanceof Error ? mutation.error.message : "Não foi possível analisar a agenda."}</p>}
      {result && <div className="space-y-3 rounded-lg border border-border bg-background p-4" aria-live="polite">
        <h3 className="font-semibold">{result.ok ? "Sugestões para sua agenda" : "Análise não concluída"}</h3>
        {result.ok ? <>
          <p className="text-xs text-muted-foreground">{formatDateKey(result.from)} – {formatDateKey(result.to)} · {result.timezone} · {result.appointmentCount} agendamento(s) · {result.freeSlotCount} horário(s) livre(s)</p>
          <ul className="flex flex-wrap gap-2 text-xs">{result.professionals.map((professional) => <li key={professional.label} className="rounded-md bg-muted px-2 py-1">{professional.label}: {professional.name}</li>)}</ul>
        </> : <p role="alert" className="text-sm text-destructive">{result.error}</p>}
        {result.text && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{result.text}</p>}
        <p className="border-t border-border pt-3 text-xs text-muted-foreground">A IA pode errar. Nenhum agendamento foi alterado. Confira a disponibilidade atual e combine qualquer ajuste com clientes e equipe.</p>
      </div>}
    </div>}
  </section>;
}