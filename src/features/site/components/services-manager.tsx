import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Clock, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { createService, deleteService, updateService, type ServiceRow } from "../api";
import { brl } from "../model";
import { parsePriceToCents, serviceSchema, type ServiceInput } from "../schemas";

const centsToInput = (c: number) => (c / 100).toFixed(2).replace(".", ",");

/** Services are live data (also used by the agenda), so changes apply immediately. */
export function ServicesManager({ shopId, services }: { shopId: string; services: ServiceRow[] }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<ServiceRow | "new" | null>(null);
  const [removing, setRemoving] = useState<ServiceRow | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["site-editor", shopId] });
    qc.invalidateQueries({ queryKey: ["site-preview", shopId] });
  };

  const toggle = useMutation({
    mutationFn: (s: ServiceRow) => updateService(s.id, { active: !s.active }),
    onSuccess: refresh,
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (s: ServiceRow) => deleteService(s.id),
    onSuccess: () => {
      toast.success("Serviço excluído.");
      setRemoving(null);
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted p-4 text-sm">
        <p className="max-w-xl text-muted-foreground">
          Serviços e preços são atualizados no site assim que você salva, pois também serão usados na agenda. Desative um serviço para escondê-lo.
        </p>
        <Button type="button" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" /> Novo serviço
        </Button>
      </div>

      {services.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          Nenhum serviço cadastrado. Adicione seus serviços para exibi-los com preços no site.
        </div>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {services.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-0 flex-1">
                <p className={s.active ? "font-semibold" : "font-semibold text-muted-foreground line-through"}>{s.name}</p>
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  {brl(s.price_cents)}
                  {s.duration_min ? <> · <Clock className="h-3.5 w-3.5" /> {s.duration_min} min</> : null}
                  {s.description ? ` · ${s.description}` : ""}
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <Switch checked={s.active} onCheckedChange={() => toggle.mutate(s)} aria-label={`Exibir ${s.name}`} />
                {s.active ? "Ativo" : "Oculto"}
              </label>
              <Button type="button" size="icon" variant="ghost" aria-label={`Editar ${s.name}`} onClick={() => setEditing(s)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button type="button" size="icon" variant="ghost" aria-label={`Excluir ${s.name}`} onClick={() => setRemoving(s)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <ServiceDialog shopId={shopId} service={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={refresh} />
      )}

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir “{removing?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>O serviço deixará de aparecer no site imediatamente.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); if (removing) remove.mutate(removing); }} disabled={remove.isPending}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ServiceDialog({ shopId, service, onClose, onSaved }: { shopId: string; service: ServiceRow | null; onClose: () => void; onSaved: () => void }) {
  const form = useForm<ServiceInput>({
    resolver: zodResolver(serviceSchema),
    defaultValues: service
      ? { name: service.name, description: service.description ?? "", price: centsToInput(service.price_cents), duration_min: service.duration_min ? String(service.duration_min) : "", active: service.active }
      : { name: "", description: "", price: "", duration_min: "", active: true },
  });
  const errors = form.formState.errors;
  const save = useMutation({
    mutationFn: async (v: ServiceInput) => {
      const values = {
        name: v.name.trim(),
        description: (v.description ?? "").trim(),
        price_cents: parsePriceToCents(v.price)!,
        duration_min: v.duration_min ? Number(v.duration_min) : null,
        active: v.active,
      };
      if (service) await updateService(service.id, values);
      else await createService(shopId, values);
    },
    onSuccess: () => {
      toast.success(service ? "Serviço atualizado." : "Serviço adicionado.");
      onSaved();
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{service ? "Editar serviço" : "Novo serviço"}</DialogTitle>
        </DialogHeader>
        <form id="service-form" onSubmit={form.handleSubmit((v) => save.mutate(v))} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="svc-name">Nome</Label>
            <Input id="svc-name" placeholder="Ex.: Corte masculino" {...form.register("name")} />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="svc-desc">Descrição (opcional)</Label>
            <Textarea id="svc-desc" rows={2} {...form.register("description")} />
            {errors.description && <p className="text-xs text-destructive">{errors.description.message}</p>}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="svc-price">Preço (R$)</Label>
              <Input id="svc-price" inputMode="decimal" placeholder="45,00" {...form.register("price")} />
              {errors.price && <p className="text-xs text-destructive">{errors.price.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="svc-duration">Duração aprox. (opcional)</Label>
              <Input id="svc-duration" inputMode="numeric" placeholder="Ex.: 30 min" {...form.register("duration_min")} />
              {errors.duration_min && <p className="text-xs text-destructive">{errors.duration_min.message}</p>}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={form.watch("active")} onCheckedChange={(v) => form.setValue("active", v)} />
            Exibir no site
          </label>
        </form>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="service-form" disabled={save.isPending}>{save.isPending ? "Salvando…" : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
