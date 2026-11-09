import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { CalendarDays, ExternalLink, Hourglass, Palette, ShieldCheck, Store, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { accessQuery, ROLE_LABEL } from "@/lib/access";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Início — BarberPro" }, { name: "robots", content: "noindex" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(accessQuery()),
  component: Dashboard,
});

function Dashboard() {
  const { data: access } = useSuspenseQuery(accessQuery());
  const qc = useQueryClient();
  const claim = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("claim_platform_admin");
      if (error) throw error;
      if (!data) throw new Error("A plataforma já possui um Superadmin.");
    },
    onSuccess: () => {
      toast.success("Você agora é o Superadmin da plataforma.");
      qc.invalidateQueries({ queryKey: ["access"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const firstName = access.fullName.split(" ")[0] || access.email;
  const noAccess = !access.isPlatformAdmin && access.shops.length === 0;

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm uppercase tracking-widest text-muted-foreground">Bem-vindo</p>
        <h1 className="mt-1 text-4xl font-semibold">Olá, {firstName}</h1>
      </div>

      {access.isPlatformAdmin && (
        <section className="rounded-xl bg-ink p-6 text-primary-foreground shadow-soft">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-accent" />
            <h2 className="text-xl font-semibold">Acesso Superadmin</h2>
          </div>
          <p className="mt-2 max-w-xl text-sm opacity-80">
            Você administra a plataforma inteira: cadastre barbearias, convide proprietários e controle o status de cada uma.
          </p>
          <Button asChild variant="secondary" className="mt-4">
            <Link to="/admin/barbearias">Gerenciar barbearias</Link>
          </Button>
        </section>
      )}

      {access.shops.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Suas barbearias</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {access.shops.map((s) => (
              <div key={s.membershipId} className="rounded-xl border border-border bg-card p-5 shadow-soft">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Store className="h-4 w-4 text-accent" />
                    <span className="font-semibold">{s.barbershop.name}</span>
                  </div>
                  <Badge variant="secondary">{ROLE_LABEL[s.role]}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">/{s.barbershop.slug}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {s.barbershop.status === "active" && (
                    <Button asChild size="sm">
                      <Link to="/painel/$shopId/agenda" params={{ shopId: s.barbershop.id }}>
                        <CalendarDays className="h-4 w-4" /> {s.role === "owner" ? "Agenda" : "Minha agenda"}
                      </Link>
                    </Button>
                  )}
                  {s.role === "owner" && s.barbershop.status === "active" && (
                    <Button asChild size="sm" variant="outline">
                      <Link to="/painel/$shopId/equipe" params={{ shopId: s.barbershop.id }}>
                        <Users className="h-4 w-4" /> Equipe
                      </Link>
                    </Button>
                  )}
                  {s.role === "owner" && s.barbershop.status === "active" && (
                    <Button asChild size="sm" variant="outline">
                      <Link to="/painel/$shopId/site" params={{ shopId: s.barbershop.id }}>
                        <Palette className="h-4 w-4" /> Personalizar site
                      </Link>
                    </Button>
                  )}
                  {s.barbershop.status === "active" && (
                    <Button asChild size="sm" variant="outline">
                      <a href={`/${s.barbershop.slug}`} target="_blank" rel="noreferrer">
                        <ExternalLink className="h-4 w-4" /> Ver site
                      </a>
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {noAccess && (
        <section className="rounded-xl border border-dashed border-border bg-card p-6">
          <div className="flex items-center gap-3">
            <Hourglass className="h-5 w-5 text-accent" />
            <h2 className="text-xl font-semibold">Aguardando convite</h2>
          </div>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">
            Sua conta ainda não está vinculada a nenhuma barbearia. Peça ao dono da barbearia (ou ao
            administrador da plataforma) para enviar um convite para {access.email}.
          </p>
          {!access.platformHasAdmin && (
            <div className="mt-5 rounded-lg bg-muted p-4">
              <p className="text-sm">
                A plataforma ainda não tem um Superadmin. Como primeiro usuário, você pode assumir esse papel.
              </p>
              <Button className="mt-3" onClick={() => claim.mutate()} disabled={claim.isPending}>
                Tornar-me Superadmin
              </Button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
