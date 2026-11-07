import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { getPublicSite } from "@/features/site/site.functions";
import { SiteTemplate } from "@/features/site/components/site-template";

// One template for every shop: /<slug> loads that shop's published content.
export const Route = createFileRoute("/$slug/")({
  loader: async ({ params }) => {
    const site = await getPublicSite({ data: { slug: params.slug } });
    if (!site) throw notFound();
    return site;
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Barbearia indisponível — BarberPro" }, { name: "robots", content: "noindex" }] };
    const about = loaderData.aboutText.replace(/\s+/g, " ").trim();
    const desc = (about || `${loaderData.name}: ${loaderData.tagline}${loaderData.address ? ` ${loaderData.address}.` : ""} Serviços, horários e contato.`).slice(0, 160);
    return {
      meta: [
        { title: `${loaderData.name} — Barbearia` },
        { name: "description", content: desc },
        { property: "og:title", content: `${loaderData.name} — Barbearia` },
        { property: "og:description", content: desc },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "theme-color", content: loaderData.secondaryColor },
      ],
    };
  },
  notFoundComponent: () => (
    <div className="flex min-h-screen items-center justify-center bg-site-ink p-6 text-center text-site-cream">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-site-gold">BarberPro</p>
        <h1 className="mt-4 font-display text-4xl font-semibold">Barbearia indisponível</h1>
        <p className="mt-3 text-sm text-site-cream/60">Este endereço não existe ou a barbearia não está ativa no momento.</p>
        <Link to="/" className="mt-6 inline-block text-sm underline">Ir para o início</Link>
      </div>
    </div>
  ),
  component: PublicSite,
});

function PublicSite() {
  const site = Route.useLoaderData();
  return <SiteTemplate site={site} />;
}
