import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/convite/$token")({
  ssr: false,
  head: () => ({ meta: [{ title: "Convite — BarberPro" }, { name: "description", content: "Aceite seu convite para uma barbearia no BarberPro." }, { name: "robots", content: "noindex" }] }),
  component: Invite,
});

function Invite() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [state, setState] = useState<"checking" | "signedOut" | "ready" | "error">("checking");
  const [error, setError] = useState("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setState(data.user ? "ready" : "signedOut"));
  }, []);

  async function accept() {
    const { error } = await supabase.rpc("accept_invitation", { _token: token });
    if (error) { setError(error.message); setState("error"); return; }
    await qc.invalidateQueries({ queryKey: ["access"] });
    navigate({ to: "/dashboard" });
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-4">
        <Brand />
        <h1 className="text-3xl font-semibold">Convite para barbearia</h1>
        {state === "signedOut" && (
          <>
            <p className="text-sm text-muted-foreground">Entre ou crie sua conta com o e-mail que recebeu o convite.</p>
            <Button asChild className="w-full"><Link to="/auth" search={{ redirect: `/convite/${token}` }}>Entrar para aceitar</Link></Button>
          </>
        )}
        {state === "ready" && <Button className="w-full" onClick={accept}>Aceitar convite</Button>}
        {state === "error" && <p className="rounded-lg bg-muted p-4 text-sm text-destructive">{error}</p>}
      </div>
    </div>
  );
}
