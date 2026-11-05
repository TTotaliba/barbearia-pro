import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/definir-senha")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Criar senha — BarberPro" },
      { name: "description", content: "Crie a senha da sua conta BarberPro para acessar sua barbearia." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SetPassword,
});

function SetPassword() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [state, setState] = useState<"checking" | "ready" | "invalid">("checking");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("error")) {
      setState("invalid");
      return;
    }
    // The invite link signs the user in; the client reads the session from the URL.
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        setEmail(data.session.user.email ?? "");
        setState("ready");
      } else setState("invalid");
    });
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      toast.error("As senhas não coincidem.");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Senha criada. Bem-vindo ao BarberPro!");
    await qc.invalidateQueries({ queryKey: ["access"] });
    navigate({ to: "/dashboard", replace: true });
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-4">
        <Brand />
        <h1 className="text-3xl font-semibold">Crie sua senha</h1>
        {state === "checking" && <p className="text-sm text-muted-foreground">Validando convite...</p>}
        {state === "invalid" && (
          <div className="space-y-3 rounded-lg bg-muted p-4 text-sm">
            <p>Este link de convite é inválido ou expirou. Peça ao administrador da plataforma para reenviar o convite.</p>
            <Link to="/auth" className="font-medium underline">Ir para o login</Link>
          </div>
        )}
        {state === "ready" && (
          <form onSubmit={submit} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Defina a senha de acesso para <strong className="text-foreground">{email}</strong>.
            </p>
            <div className="space-y-2">
              <Label htmlFor="pw">Senha</Label>
              <Input id="pw" type="password" minLength={8} required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pw2">Confirmar senha</Label>
              <Input id="pw2" type="password" minLength={8} required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </div>
            <Button className="w-full" disabled={loading}>{loading ? "Salvando..." : "Criar senha e entrar"}</Button>
          </form>
        )}
      </div>
    </div>
  );
}
