import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { safeRedirect } from "@/lib/access";
import heroPhoto from "@/assets/site/hero-default.jpg";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Mode = "login" | "signup" | "forgot";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { redirect?: string | undefined } => ({ redirect: typeof s["redirect"] === "string" ? (s["redirect"] as string) : undefined }),
  head: () => ({
    meta: [
      { title: "Entrar — BarberPro" },
      { name: "description", content: "Acesse sua conta BarberPro para gerenciar sua barbearia." },
      { property: "og:title", content: "Entrar — BarberPro" },
      { property: "og:description", content: "Acesse sua conta BarberPro." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { redirect } = Route.useSearch();
  const target = safeRedirect(redirect);
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("login");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", password: "" });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email: form.email, password: form.password });
        if (error) throw error;
        navigate({ to: target });
      } else if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email: form.email,
          password: form.password,
          options: { emailRedirectTo: window.location.origin + target, data: { full_name: form.name.trim() } },
        });
        if (error) throw error;
        setSent("Enviamos um link de confirmação para seu e-mail.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(form.email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setSent("Se o e-mail existir, você receberá um link para redefinir a senha.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Algo deu errado");
    } finally {
      setLoading(false);
    }
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <div className="hidden flex-col justify-between bg-cover bg-center p-12 md:flex" style={{ backgroundImage: `linear-gradient(rgb(8 8 8 / .55), rgb(8 8 8 / .85)), url(${heroPhoto})` }}>
        <Link to="/"><Brand /></Link>
        <blockquote className="font-display text-4xl font-light leading-snug">
          A cadeira certa, no horário certo.<span className="text-accent"> Sua barbearia, organizada.</span>
        </blockquote>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <Link to="/" className="md:hidden"><Brand /></Link>
          <h1 className="mt-8 text-3xl font-semibold md:mt-0">
            {mode === "login" ? "Entrar" : mode === "signup" ? "Criar conta" : "Recuperar senha"}
          </h1>
          {sent ? (
            <div className="mt-6 rounded-lg bg-muted p-4 text-sm">
              {sent}
              <button className="mt-3 block font-medium underline" onClick={() => { setSent(null); setMode("login"); }}>
                Voltar ao login
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-6 space-y-4">
              {mode === "signup" && (
                <div className="space-y-2">
                  <Label htmlFor="name">Nome completo</Label>
                  <Input id="name" value={form.name} onChange={set("name")} required maxLength={100} />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="email">E-mail</Label>
                <Input id="email" type="email" value={form.email} onChange={set("email")} required autoComplete="email" />
              </div>
              {mode !== "forgot" && (
                <div className="space-y-2">
                  <Label htmlFor="password">Senha</Label>
                  <Input id="password" type="password" value={form.password} onChange={set("password")} required minLength={mode === "signup" ? 8 : undefined} autoComplete={mode === "signup" ? "new-password" : "current-password"} />
                </div>
              )}
              <Button className="w-full" disabled={loading}>
                {mode === "login" ? "Entrar" : mode === "signup" ? "Criar conta" : "Enviar link"}
              </Button>
              <div className="flex justify-between text-sm text-muted-foreground">
                {mode === "login" ? (
                  <>
                    <button type="button" onClick={() => setMode("signup")} className="hover:text-foreground">Criar conta</button>
                    <button type="button" onClick={() => setMode("forgot")} className="hover:text-foreground">Esqueci a senha</button>
                  </>
                ) : (
                  <button type="button" onClick={() => setMode("login")} className="hover:text-foreground">Já tenho conta</button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
