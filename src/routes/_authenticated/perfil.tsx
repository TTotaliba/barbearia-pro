import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { accessQuery } from "@/lib/access";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/perfil")({
  head: () => ({ meta: [{ title: "Meu perfil — BarberPro" }, { name: "robots", content: "noindex" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(accessQuery()),
  component: Profile,
});

function Profile() {
  const { data: access } = useSuspenseQuery(accessQuery());
  const qc = useQueryClient();
  const [name, setName] = useState(access.fullName);
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");

  const saveName = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("profiles").update({ full_name: name.trim() }).eq("id", access.userId);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Perfil atualizado"); qc.invalidateQueries({ queryKey: ["access"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const savePassword = useMutation({
    mutationFn: async () => {
      if (password.length < 8) throw new Error("A senha precisa ter ao menos 8 caracteres");
      const { error } = await supabase.auth.updateUser({ password, current_password: current } as never);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Senha alterada"); setCurrent(""); setPassword(""); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="max-w-lg space-y-10">
      <h1 className="text-4xl font-semibold">Meu perfil</h1>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); saveName.mutate(); }}>
        <div className="space-y-2"><Label>E-mail</Label><Input value={access.email} disabled /></div>
        <div className="space-y-2">
          <Label htmlFor="name">Nome completo</Label>
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
        </div>
        <Button disabled={saveName.isPending}>Salvar</Button>
      </form>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); savePassword.mutate(); }}>
        <h2 className="text-xl font-semibold">Alterar senha</h2>
        <div className="space-y-2">
          <Label htmlFor="cur">Senha atual</Label>
          <Input id="cur" type="password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="new">Nova senha</Label>
          <Input id="new" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
        </div>
        <Button variant="outline" disabled={savePassword.isPending}>Alterar senha</Button>
      </form>
    </div>
  );
}
