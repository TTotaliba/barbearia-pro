import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarClock, ShieldCheck, Users } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BarberPro — Gestão profissional para barbearias" },
      { name: "description", content: "Agenda, equipe, clientes e financeiro da sua barbearia em uma plataforma segura." },
      { property: "og:title", content: "BarberPro — Gestão profissional para barbearias" },
      { property: "og:description", content: "Agenda, equipe, clientes e financeiro da sua barbearia em uma plataforma segura." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const features = [
  { icon: CalendarClock, title: "Agenda por barbeiro", text: "Horários sem conflito, folgas e bloqueios." },
  { icon: Users, title: "Equipe e comissões", text: "Cada barbeiro vê só o que é dele." },
  { icon: ShieldCheck, title: "Dados isolados", text: "Cada barbearia com seus próprios dados e identidade." },
];

function Index() {
  return (
    <div className="min-h-screen bg-ink text-primary-foreground">
      <header className="mx-auto flex max-w-6xl items-center justify-between p-6">
        <Brand />
        <Button asChild variant="secondary" size="sm"><Link to="/auth">Entrar</Link></Button>
      </header>
      <main className="mx-auto max-w-6xl px-6 pb-24 pt-16 md:pt-28">
        <p className="text-sm uppercase tracking-[0.3em] text-accent">Plataforma para barbearias</p>
        <h1 className="mt-4 max-w-3xl text-5xl font-semibold leading-[1.05] md:text-7xl">
          Sua barbearia, no ritmo certo.
        </h1>
        <p className="mt-6 max-w-xl text-lg opacity-75">
          Agenda, equipe, clientes e financeiro em um só lugar — com a identidade da sua marca.
        </p>
        <Button asChild size="lg" className="mt-10 bg-accent text-accent-foreground hover:bg-accent/90">
          <Link to="/auth">Acessar minha conta</Link>
        </Button>
        <div className="mt-24 grid gap-8 border-t border-sidebar-border pt-10 md:grid-cols-3">
          {features.map(({ icon: Icon, title, text }) => (
            <div key={title}>
              <Icon className="h-5 w-5 text-accent" />
              <h2 className="mt-3 text-xl font-semibold">{title}</h2>
              <p className="mt-1 text-sm opacity-70">{text}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
