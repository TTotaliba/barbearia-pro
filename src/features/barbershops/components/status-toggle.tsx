import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { setShopStatus } from "../api";

/** Confirmation dialog + mutation to activate/suspend a barbershop. */
export function useStatusToggle() {
  const qc = useQueryClient();
  const [target, setTarget] = useState<{ id: string; name: string; status: "active" | "suspended" } | null>(null);

  const mutation = useMutation({
    mutationFn: (t: { id: string; status: "active" | "suspended" }) =>
      setShopStatus(t.id, t.status === "active" ? "suspended" : "active"),
    onSuccess: (_d, t) => {
      toast.success(t.status === "active" ? "Barbearia suspensa." : "Barbearia ativada.");
      qc.invalidateQueries({ queryKey: ["admin", "barbershops"] });
      setTarget(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const suspending = target?.status === "active";
  const dialog = (
    <AlertDialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{suspending ? "Suspender" : "Ativar"} {target?.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            {suspending
              ? "O proprietário e a equipe perdem o acesso ao painel e o site público sai do ar até a barbearia ser reativada. Nenhum dado é apagado."
              : "O proprietário e a equipe voltam a ter acesso e o site público volta ao ar."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={mutation.isPending}
            onClick={(e) => {
              e.preventDefault();
              if (target) mutation.mutate(target);
            }}
          >
            {suspending ? "Suspender" : "Ativar"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { ask: setTarget, dialog };
}
