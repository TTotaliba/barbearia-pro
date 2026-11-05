import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { Clock, Mail, MapPin, MessageCircle, Phone, Scissors } from "lucide-react";
import { getPublicBarbershop } from "@/features/barbershops/public.functions";
import { formatPhone, whatsappLink } from "@/features/barbershops/schemas";

const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const brl = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const Route = createFileRoute("/b/$slug")({
  loader: async ({ params }) => {
    const shop = await getPublicBarbershop({ data: { slug: params.slug } });
    if (!shop) throw notFound();
    return shop;
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Barbearia indisponível — BarberPro" }, { name: "robots", content: "noindex" }] };
    const desc = loaderData.address
      ? `${loaderData.name} — ${loaderData.address}. Horários, serviços e contato.`
      : `${loaderData.name}: horários, serviços e contato.`;
    return {
      meta: [
        { title: `${loaderData.name} — Barbearia` },
        { name: "description", content: desc },
        { property: "og:title", content: loaderData.name },
        { property: "og:description", content: desc },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  notFoundComponent: () => (
    <div className="flex min-h-screen items-center justify-center p-6 text-center">
      <div>
        <h1 className="text-3xl font-semibold">Barbearia indisponível</h1>
        <p className="mt-2 text-sm text-muted-foreground">Este endereço não existe ou a barbearia não está ativa no momento.</p>
        <Link to="/" className="mt-4 inline-block text-sm underline">Ir para o início</Link>
      </div>
    </div>
  ),
  component: PublicShop,
});

function PublicShop() {
  const shop = Route.useLoaderData();
  // Tenant brand colors come from the barbershop's own settings.
  const brand = { "--shop-primary": shop.primary_color, "--shop-secondary": shop.secondary_color } as CSSProperties;

  return (
    <div style={brand} className="min-h-screen bg-background">
      <header className="bg-[var(--shop-secondary)] text-primary-foreground">
        <div className="mx-auto flex max-w-5xl items-center gap-4 px-6 py-5">
          {shop.logoSignedUrl ? (
            <img src={shop.logoSignedUrl} alt={`Logotipo ${shop.name}`} className="h-12 w-12 rounded-lg object-cover" />
          ) : (
            <span className="grid h-12 w-12 place-items-center rounded-lg bg-[var(--shop-primary)]">
              <Scissors className="h-5 w-5" />
            </span>
          )}
          <span className="font-display text-xl font-semibold">{shop.name}</span>
        </div>
        <div className="mx-auto max-w-5xl px-6 pb-16 pt-10">
          <p className="text-sm uppercase tracking-widest opacity-70">Barbearia</p>
          <h1 className="mt-2 max-w-2xl font-display text-5xl font-semibold leading-tight md:text-6xl">{shop.name}</h1>
          {shop.address && (
            <p className="mt-4 flex items-center gap-2 opacity-80"><MapPin className="h-4 w-4" /> {shop.address}</p>
          )}
          <div className="mt-8 flex flex-wrap gap-3">
            {shop.whatsapp && (
              <a href={whatsappLink(shop.whatsapp)} target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-md bg-[var(--shop-primary)] px-5 py-3 text-sm font-semibold text-[var(--shop-secondary)] transition-opacity hover:opacity-90">
                <MessageCircle className="h-4 w-4" /> Falar no WhatsApp
              </a>
            )}
            {shop.phone && (
              <a href={`tel:+55${shop.phone.length <= 11 ? shop.phone : shop.phone.slice(2)}`}
                className="inline-flex items-center gap-2 rounded-md border border-primary-foreground/30 px-5 py-3 text-sm font-semibold hover:bg-primary-foreground/10">
                <Phone className="h-4 w-4" /> Ligar
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-10 px-6 py-14 md:grid-cols-[1.4fr_1fr]">
        <section>
          <h2 className="font-display text-3xl font-semibold">Serviços</h2>
          {shop.services.length > 0 ? (
            <ul className="mt-6 divide-y divide-border">
              {shop.services.map((s) => (
                <li key={s.name} className="flex items-start justify-between gap-4 py-4">
                  <div>
                    <div className="font-semibold">{s.name}</div>
                    {s.description && <p className="text-sm text-muted-foreground">{s.description}</p>}
                    <p className="text-xs text-muted-foreground">{s.duration_min} min</p>
                  </div>
                  <div className="font-semibold">{brl(s.price_cents)}</div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-muted-foreground">Consulte os serviços e valores diretamente com a barbearia.</p>
          )}
        </section>

        <aside className="space-y-8">
          <div className="rounded-xl border border-border bg-card p-6">
            <h2 className="flex items-center gap-2 font-semibold"><Clock className="h-4 w-4" /> Horários</h2>
            <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
              {shop.hours.map((h) => (
                <div key={h.weekday} className="contents">
                  <dt className="text-muted-foreground">{WEEKDAYS[h.weekday]}</dt>
                  <dd>{h.closed ? "Fechado" : `${h.opens_at?.slice(0, 5)} – ${h.closes_at?.slice(0, 5)}`}</dd>
                </div>
              ))}
            </dl>
          </div>
          {(shop.phone || shop.whatsapp || shop.email) && (
            <div className="rounded-xl border border-border bg-card p-6">
              <h2 className="font-semibold">Contato</h2>
              <ul className="mt-4 space-y-3 text-sm">
                {shop.phone && <li className="flex items-center gap-2"><Phone className="h-4 w-4 text-muted-foreground" /> {formatPhone(shop.phone)}</li>}
                {shop.whatsapp && <li className="flex items-center gap-2"><MessageCircle className="h-4 w-4 text-muted-foreground" /> {formatPhone(shop.whatsapp)}</li>}
                {shop.email && <li className="flex items-center gap-2"><Mail className="h-4 w-4 text-muted-foreground" /> <a href={`mailto:${shop.email}`} className="underline">{shop.email}</a></li>}
              </ul>
            </div>
          )}
        </aside>
      </main>

      <footer className="border-t border-border py-6 text-center text-xs text-muted-foreground">
        Site da barbearia · BarberPro
      </footer>
    </div>
  );
}
