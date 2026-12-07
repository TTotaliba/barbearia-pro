import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeDollarSign, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { financeKeys, paymentInfoQuery, registerPayment, reversePayment } from "../api";
import { amountInput, METHOD_LABEL, money, parseAmount, type PaymentMethod } from "../model";

/** Payment block of a completed appointment. Writes are re-checked by the database (finance permission). */
export function PaymentSection({ shopId, appointmentId, priceCents, canManage, isOwner }: { shopId: string; appointmentId: string; priceCents: number; canManage: boolean; isOwner: boolean }) {
  const qc = useQueryClient();
  const info = useQuery(paymentInfoQuery(appointmentId));
  const [method, setMethod] = useState<PaymentMethod>("pix");
  const [amount, setAmount] = useState(amountInput(priceCents / 100));
  const [confirmReverse, setConfirmReverse] = useState(false);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["payment-info", appointmentId] }); qc.invalidateQueries({ queryKey: financeKeys.all(shopId) }); qc.invalidateQueries({ queryKey: ["my-finance", shopId] }); };
  const pay = useMutation({ mutationFn: () => registerPayment(appointmentId, method, parseAmount(amount)!), onSuccess: () => { toast.success("Pagamento registrado. Receita e comissão lançadas."); refresh(); }, onError: (e: Error) => toast.error(e.message) });
  const rev = useMutation({ mutationFn: () => reversePayment(appointmentId), onSuccess: () => { toast.success("Pagamento estornado. O histórico foi mantido."); setConfirmReverse(false); refresh(); }, onError: (e: Error) => toast.error(e.message) });
  const d = info.data;
  if (info.isLoading || !d) return null;

  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4" aria-label="Pagamento">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><BadgeDollarSign className="h-4 w-4" /> Pagamento</h3>
      {d.payment_status === "paid" ? (
        <div className="space-y-2 text-sm">
          <p><b className="text-success">Pago</b> · {money(d.amount ?? 0)} · {d.method ? METHOD_LABEL[d.method] : ""}</p>
          {d.commission_status && <p className="text-muted-foreground">Comissão {money(d.commission_amount ?? 0)} ({d.commission_scope}) · {d.commission_status === "paid" ? "repassada" : "a pagar"}</p>}
          {canManage && (confirmReverse ? (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="destructive" disabled={rev.isPending} onClick={() => rev.mutate()}>Confirmar estorno</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmReverse(false)}>Voltar</Button>
            </div>
          ) : <Button size="sm" variant="outline" onClick={() => setConfirmReverse(true)}><Undo2 className="h-4 w-4" /> Estornar pagamento</Button>)}
        </div>
      ) : canManage ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{d.payment_status === "pending" ? "Há uma receita pendente para este atendimento." : "Aguardando pagamento."} Confirme quando o cliente pagar.</p>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label htmlFor="pay-amount">Valor</Label><Input id="pay-amount" inputMode="decimal" value={amount} readOnly={!isOwner} onChange={(e) => setAmount(e.target.value)} /></div>
            <div className="space-y-1"><Label>Forma</Label>
              <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
                <SelectTrigger aria-label="Forma de pagamento do atendimento"><SelectValue /></SelectTrigger>
                <SelectContent>{(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => <SelectItem key={m} value={m}>{METHOD_LABEL[m]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <Button className="w-full" disabled={parseAmount(amount) === null || pay.isPending} onClick={() => pay.mutate()}>Confirmar pagamento</Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{d.payment_status === "pending" ? "Pagamento pendente." : "Aguardando pagamento."} O registro é feito pelo responsável financeiro.</p>
      )}
    </section>
  );
}
