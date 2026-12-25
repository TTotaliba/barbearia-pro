import { createFileRoute, Link } from "@tanstack/react-router";
import { BarChart3, CalendarCheck, CalendarClock, Check, Clock, Contact, FileSpreadsheet, Globe, HandCoins, Images, ShieldCheck, Sparkles, Users, Wallet } from "lucide-react";
import heroPhoto from "@/assets/site/hero-default.jpg";
import toolsPhoto from "@/assets/site/tools-default.jpg";
import { Brand } from "@/components/layout/brand";
import { PhotoWord } from "@/components/layout/photo-word";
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
  { icon: CalendarCheck, title: "Agendamento online", text: "O cliente reserva pelo site" },
  { icon: CalendarClock, title: "Agenda por barbeiro", text: "Horários sem conflito" },
  { icon: Clock, title: "Horários e folgas", text: "Pausas e bloqueios" },
  { icon: Contact, title: "Clientes", text: "Cadastro e contato" },
  { icon: Users, title: "Equipe", text: "Um acesso para cada barbeiro" },
  { icon: HandCoins, title: "Comissões", text: "Calculadas pela sua regra" },
  { icon: Wallet, title: "Financeiro", text: "Receitas, despesas e lucro" },
  { icon: FileSpreadsheet, title: "Relatórios", text: "Exporte em PDF e Excel" },
  { icon: Globe, title: "Site próprio", text: "Com as cores da sua marca" },
  { icon: Images, title: "Galeria de cortes", text: "Mostre o seu trabalho" },
  { icon: Sparkles, title: "Sugestões com IA", text: "Ideias para a sua agenda" },
  { icon: ShieldCheck, title: "Dados separados", text: "Cada barbearia no seu espaço" },
];

const agenda = [
  ["09:00", "Corte", "Rafael", "Concluído"],
  ["10:00", "Corte e barba", "Diego", "Confirmado"],
  ["11:00", "Barba", "Rafael", "Pendente"],
  ["14:00", "Corte", "Diego", "Confirmado"],
];

function Ticks({ items }: { items: string[] }) {
  return (
    <ul className="mt-6 space-y-3 text-sm">
      {items.map((t) => (
        <li key={t} className="flex items-center gap-3"><Check className="h-4 w-4 shrink-0 text-primary" /> {t}</li>
      ))}
    </ul>
  );
}

function Index() {
  return (
    <div className="min-h-screen overflow-x-clip bg-background text-foreground">
      <header className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5 md:px-10">
        <Brand />
        <nav className="hidden gap-8 text-sm text-muted-foreground md:flex">
          <a href="#recursos" className="hover:text-foreground">Recursos</a>
          <a href="#equipe" className="hover:text-foreground">Equipe</a>
          <a href="#financeiro" className="hover:text-foreground">Financeiro</a>
        </nav>
        <Button asChild size="sm"><Link to="/auth">Entrar</Link></Button>
      </header>
      <main>
        <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 pb-16 pt-6 md:px-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-16">
          <h1><PhotoWord lines={["BARBEARIA", "CHEIA"]} image={heroPhoto} /></h1>
          <div>
            <p className="font-display text-4xl font-light leading-tight md:text-5xl">Organize a agenda. Cuide da equipe. <span className="text-primary">Valorize cada corte.</span></p>
            <p className="mt-6 max-w-md text-muted-foreground">Agendamentos, clientes, comissões e financeiro em um só lugar, com a identidade da sua barbearia.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg"><Link to="/auth">Acessar minha conta</Link></Button>
              <Button asChild size="lg" variant="outline"><a href="#recursos">Conhecer recursos</a></Button>
            </div>
          </div>
        </section>

        <section id="recursos" className="border-t border-border">
          <div className="mx-auto grid max-w-7xl gap-10 px-5 py-20 md:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)]">
            <div>
              <h2 className="text-4xl leading-tight">Ferramentas feitas para barbearias.</h2>
              <p className="mt-5 text-muted-foreground">Do primeiro agendamento ao fechamento do mês.</p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {features.map(({ icon: Icon, title, text }) => (
                <div key={title} className="flex items-center gap-4 rounded-md bg-card p-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-md border border-primary/40 text-primary"><Icon className="h-5 w-5" strokeWidth={1.5} /></span>
                  <div className="min-w-0"><h3 className="text-base text-primary">{title}</h3><p className="text-sm text-muted-foreground">{text}</p></div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="equipe" className="border-t border-border">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-20 md:px-10 lg:grid-cols-2 lg:gap-16">
            <div className="rounded-xl bg-cover bg-center p-5 sm:p-10" style={{ backgroundImage: `url(${toolsPhoto})` }}>
              <div className="rounded-lg border border-border bg-background/95 p-5">
                <p className="mb-3 font-display text-lg">Agenda de hoje</p>
                {agenda.map(([time, service, barber, status]) => (
                  <div key={time} className="flex items-center gap-4 border-t border-border py-3 text-sm">
                    <span className="w-12 tabular-nums text-primary">{time}</span>
                    <span className="min-w-0 flex-1">{service}<span className="block text-muted-foreground">{barber}</span></span>
                    <span className="text-muted-foreground">{status}</span>
                  </div>
                ))}
                <p className="mt-2 text-xs text-muted-foreground">Dados de exemplo.</p>
              </div>
            </div>
            <div>
              <h2 className="text-4xl leading-tight md:text-5xl">Toda a equipe na mesma agenda.</h2>
              <p className="mt-5 max-w-md text-muted-foreground">O cliente só vê os horários livres. Você e os barbeiros acompanham cada atendimento.</p>
              <Ticks items={["Agendamento pelo site, a qualquer hora", "Confirmação e remarcação no painel", "Acesso próprio para cada barbeiro"]} />
            </div>
          </div>
        </section>

        <section id="financeiro" className="border-t border-border">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-20 md:px-10 lg:grid-cols-2 lg:gap-16">
            <div>
              <h2 className="text-4xl leading-tight md:text-5xl">Entenda os números da sua barbearia.</h2>
              <p className="mt-5 max-w-md text-muted-foreground">Veja o que entrou, o que saiu e quanto cada barbeiro tem a receber.</p>
              <Ticks items={["Faturamento e lucro por período", "Resultados por barbeiro e serviço", "Comissões e repasses"]} />
            </div>
            <div className="rounded-xl border border-border bg-card p-6">
              <div className="flex items-start justify-between gap-4"><p className="flex items-center gap-2 font-display text-lg"><BarChart3 className="h-4 w-4 text-primary" /> Faturamento</p><p className="font-display text-2xl text-primary">R$ 18.400</p></div>
              <svg viewBox="0 0 600 220" className="mt-6 w-full text-primary" role="img" aria-label="Exemplo de gráfico de faturamento em alta">
                <defs><linearGradient id="home-fill" x1="0" y1="0" x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".32" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
                {[40, 100, 160].map((y) => <path key={y} d={`M0 ${y}H600`} stroke="var(--border)" />)}
                <path d="M0 180L60 150 120 165 180 110 240 128 300 78 360 104 420 62 480 84 540 38 600 52V220H0Z" fill="url(#home-fill)" />
                <path d="M0 180L60 150 120 165 180 110 240 128 300 78 360 104 420 62 480 84 540 38 600 52" fill="none" stroke="currentColor" strokeWidth="2.5" />
              </svg>
              <p className="mt-3 text-xs text-muted-foreground">Dados de exemplo.</p>
            </div>
          </div>
        </section>

        <section className="bg-cover bg-center" style={{ backgroundImage: `linear-gradient(90deg, rgb(8 8 8 / .94), rgb(8 8 8 / .6)), url(${heroPhoto})` }}>
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-8 px-5 py-24 md:px-10">
            <h2 className="max-w-xl text-4xl leading-tight md:text-5xl">Sua barbearia, no ritmo certo.</h2>
            <Button asChild size="lg"><Link to="/auth">Acessar minha conta</Link></Button>
          </div>
        </section>
      </main>
      <footer className="border-t border-border"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-muted-foreground md:px-10"><Brand /><span>Gestão profissional para barbearias.</span></div></footer>
    </div>
  );
}
