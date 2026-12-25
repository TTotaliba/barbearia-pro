import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { ArrowDown, ArrowUpRight, Clock, Mail, MapPin, Menu, MessageCircle, Phone, Scissors, X } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { formatPhone, whatsappLink } from "@/features/barbershops/schemas";
import { PhotoWord, posterLines } from "@/components/layout/photo-word";
import { cn } from "@/lib/utils";
import heroDefault from "@/assets/site/hero-default.jpg";
import aboutDefault from "@/assets/site/about-default.jpg";
import toolsDefault from "@/assets/site/tools-default.jpg";
import { brl, openStatus, readableForeground, WEEKDAYS, type SiteData } from "../model";
import { BookingButton } from "./booking-button";
import { Reveal } from "./reveal";
import { SOCIAL_LABEL, SocialIcon } from "./social-icon";

const FG = { dark: "var(--site-ink)", light: "var(--site-cream)" } as const;

function Eyebrow({ children, className }: { children: string; className?: string }) {
  return (
    <p className={cn("flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.32em]", className)}>
      <span className="h-px w-10 bg-[var(--shop-primary)]" />
      {children}
    </p>
  );
}

function Monogram({ name, className }: { name: string; className?: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
  return (
    <span className={cn("grid place-items-center bg-[var(--shop-primary)] font-display font-semibold text-[var(--shop-primary-fg)]", className)}>
      {initials || <Scissors className="h-4 w-4" />}
    </span>
  );
}

/**
 * The single site template shared by every barbershop. All content comes from `site`;
 * the shop's own colors are applied through --shop-* CSS variables.
 */
export function SiteTemplate({ site }: { site: SiteData }) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [status, setStatus] = useState<ReturnType<typeof openStatus>>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  // Computed after hydration: depends on the visitor's clock.
  useEffect(() => setStatus(openStatus(site.hours, site.timezone)), [site.hours, site.timezone]);

  const vars = useMemo(
    () =>
      ({
        "--shop-primary": site.primaryColor,
        "--shop-primary-fg": FG[readableForeground(site.primaryColor)],
        "--shop-secondary": site.secondaryColor,
        "--shop-secondary-fg": FG[readableForeground(site.secondaryColor)],
      }) as CSSProperties,
    [site.primaryColor, site.secondaryColor],
  );

  const nav = [
    { href: "#sobre", label: "Sobre" },
    { href: "#servicos", label: "Serviços" },
    ...(site.team.length ? [{ href: "#equipe", label: "Equipe" }] : []),
    ...(site.gallery.length ? [{ href: "#galeria", label: "Galeria" }] : []),
    { href: "#contato", label: "Contato" },
  ];
  const aboutParagraphs = site.aboutText
    ? site.aboutText.split(/\n+/).filter((p) => p.trim())
    : [
        `Seja bem-vindo à ${site.name}. Confira nossos serviços e valores, conheça o nosso espaço e fale com a gente para reservar o seu horário.`,
      ];
  const mapsQuery = site.address ? encodeURIComponent(site.address) : null;
  const year = new Date().getFullYear();

  return (
    <div style={vars} className="min-h-screen bg-site-ink pb-20 font-sans text-site-cream antialiased md:pb-0">
      {/* ---------- Header ---------- */}
      <header
        style={{ top: "var(--site-top, 0px)" }}
        className={cn(
          "fixed inset-x-0 z-40 transition-all duration-500",
          scrolled
            ? "bg-[color-mix(in_oklab,var(--shop-secondary)_92%,transparent)] py-3 text-[var(--shop-secondary-fg)] shadow-site backdrop-blur-md"
            : "py-5 text-[var(--shop-secondary-fg)]",
        )}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-5 md:px-10">
          <a href="#inicio" className="flex min-w-0 items-center gap-3">
            {site.logoUrl ? (
              <img src={site.logoUrl} alt={`Logotipo ${site.name}`} className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-[var(--shop-primary)]" />
            ) : (
              <Monogram name={site.name} className="h-11 w-11 shrink-0 rounded-full text-sm" />
            )}
            <span className="truncate font-display text-lg font-semibold tracking-tight md:text-xl">{site.name}</span>
          </a>
          <nav className="hidden items-center gap-8 lg:flex">
            {nav.map((n) => (
              <a key={n.href} href={n.href} className="relative text-xs font-semibold uppercase tracking-[0.22em] opacity-80 transition-opacity after:absolute after:-bottom-1.5 after:left-0 after:h-px after:w-0 after:bg-[var(--shop-primary)] after:transition-all hover:opacity-100 hover:after:w-full">
                {n.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <BookingButton shop={site} variant="compact" className="hidden sm:inline-flex" />
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <button aria-label="Abrir menu" className="grid h-11 w-11 place-items-center border border-current/30 lg:hidden">
                  <Menu className="h-5 w-5" />
                </button>
              </SheetTrigger>
              <SheetContent side="right" style={vars} className="w-full border-none bg-site-ink p-0 text-site-cream sm:max-w-sm [&>button]:hidden">
                <SheetTitle className="sr-only">Menu</SheetTitle>
                <div className="flex h-full flex-col p-8">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xl font-semibold">{site.name}</span>
                    <button aria-label="Fechar menu" onClick={() => setMenuOpen(false)} className="grid h-10 w-10 place-items-center border border-site-cream/20">
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  <nav className="mt-14 flex flex-col gap-6">
                    {nav.map((n, i) => (
                      <a key={n.href} href={n.href} onClick={() => setMenuOpen(false)} className="flex items-baseline gap-4 font-display text-4xl">
                        <span className="font-sans text-xs text-[var(--shop-primary)]">0{i + 1}</span>
                        {n.label}
                      </a>
                    ))}
                  </nav>
                  <div className="mt-auto space-y-4">
                    <BookingButton shop={site} className="w-full" />
                    {site.social.length > 0 && (
                      <div className="flex gap-3">
                        {site.social.map((s) => (
                          <a key={s.network} href={s.url} target="_blank" rel="noreferrer" aria-label={SOCIAL_LABEL[s.network]} className="grid h-10 w-10 place-items-center border border-site-cream/20">
                            <SocialIcon network={s.network} />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      {/* ---------- Hero ---------- */}
      <section id="inicio" className="relative isolate flex min-h-[100svh] flex-col justify-end overflow-hidden bg-[var(--shop-secondary)] text-[var(--shop-secondary-fg)]">
        <img
          src={site.heroUrl ?? heroDefault}
          alt=""
          fetchPriority="high"
          className="absolute inset-0 -z-20 h-full w-full animate-kenburns object-cover opacity-60"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[var(--shop-secondary)] via-[color-mix(in_oklab,var(--shop-secondary)_55%,transparent)] to-[color-mix(in_oklab,var(--shop-secondary)_30%,transparent)]" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[color-mix(in_oklab,var(--shop-secondary)_85%,transparent)] via-transparent to-transparent" />

        <div className="mx-auto w-full max-w-7xl px-5 pb-14 pt-36 md:px-10 md:pb-20">
          <div className="animate-rise" style={{ "--rise-delay": "100ms" } as CSSProperties}>
            <Eyebrow className="text-[var(--shop-primary)]">Barbearia</Eyebrow>
          </div>
          <h1 className="mt-6 max-w-4xl animate-rise" style={{ "--rise-delay": "250ms" } as CSSProperties}>
            {/* Photo lettering needs a dark backdrop; light shop colors get plain text. */}
            {readableForeground(site.secondaryColor) === "light" ? (
              <PhotoWord even lines={posterLines(site.name)} image={site.heroUrl ?? heroDefault} />
            ) : (
              <span className="font-display text-[clamp(3rem,10vw,8rem)] leading-[0.95]">{site.name}</span>
            )}
          </h1>
          <p className="mt-6 max-w-xl animate-rise font-display text-xl opacity-85 md:text-2xl" style={{ "--rise-delay": "450ms" } as CSSProperties}>
            {site.tagline}
          </p>
          <div className="mt-10 flex animate-rise flex-wrap gap-3" style={{ "--rise-delay": "600ms" } as CSSProperties}>
            <BookingButton shop={site} />
            <a href="#servicos" className="inline-flex items-center gap-2 border border-current/40 px-7 py-4 text-xs font-semibold uppercase tracking-[0.16em] transition-colors hover:border-current">
              Ver serviços <ArrowDown className="h-4 w-4" />
            </a>
          </div>
        </div>

        <div className="border-t border-current/15">
          <div className="mx-auto grid max-w-7xl gap-px px-5 text-sm md:grid-cols-3 md:px-10">
            <div className="flex items-center gap-3 py-5 md:pr-6">
              <MapPin className="h-4 w-4 shrink-0 text-[var(--shop-primary)]" />
              <span className="opacity-80">{site.address ?? "Endereço em breve"}</span>
            </div>
            <div className="flex items-center gap-3 border-current/15 py-5 md:border-x md:px-6">
              <Clock className="h-4 w-4 shrink-0 text-[var(--shop-primary)]" />
              <span className="opacity-80">{status?.label ?? "Confira nossos horários"}</span>
              {status && <span className={cn("h-2 w-2 rounded-full", status.open ? "bg-success" : "bg-site-smoke")} />}
            </div>
            <div className="hidden items-center gap-3 py-5 md:flex md:pl-6">
              {site.whatsapp ? <MessageCircle className="h-4 w-4 shrink-0 text-[var(--shop-primary)]" /> : <Phone className="h-4 w-4 shrink-0 text-[var(--shop-primary)]" />}
              <span className="opacity-80">{formatPhone(site.whatsapp ?? site.phone) || "Fale conosco"}</span>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Services marquee ---------- */}
      {site.services.length > 0 && (
        <div aria-hidden className="overflow-hidden bg-[var(--shop-primary)] py-4 text-[var(--shop-primary-fg)]">
          <div className="flex w-max animate-marquee gap-10 whitespace-nowrap font-display text-2xl">
            {[0, 1].map((k) => (
              <div key={k} className="flex gap-10">
                {Array.from({ length: Math.max(2, Math.ceil(8 / site.services.length)) }).flatMap((_, r) =>
                  site.services.map((s, i) => (
                    <span key={`${k}-${r}-${i}`} className="flex items-center gap-10">
                      {s.name} <Scissors className="h-4 w-4 opacity-60" />
                    </span>
                  )),
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---------- About ---------- */}
      <section id="sobre" className="scroll-mt-20 border-t border-site-cream/10 bg-site-ink py-24 md:py-32">
        <div className="mx-auto grid max-w-7xl items-center gap-16 px-5 md:grid-cols-12 md:px-10">
          <Reveal className="relative md:col-span-5">
            <div className="absolute -bottom-5 -left-5 h-full w-full border border-[var(--shop-primary)]/40" />
            <img src={site.aboutUrl ?? aboutDefault} alt={`Ambiente da ${site.name}`} loading="lazy" className="relative aspect-[4/5] w-full object-cover shadow-site" />
            <div className="absolute -right-4 top-10 hidden bg-site-ink px-6 py-5 text-site-cream shadow-site md:block">
              <Scissors className="h-5 w-5 text-[var(--shop-primary)]" />
              <p className="mt-2 font-display text-lg">Feito à mão</p>
            </div>
          </Reveal>
          <Reveal delay={150} className="md:col-span-6 md:col-start-7">
            <Eyebrow className="text-[var(--shop-primary)]">Sobre nós</Eyebrow>
            <h2 className="mt-6 font-display text-4xl font-light leading-[1.05] md:text-6xl">{site.aboutTitle}</h2>
            <div className="mt-8 space-y-5 text-lg leading-relaxed text-site-cream/75">
              {aboutParagraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-6">
              <BookingButton shop={site} />
              {site.address && (
                <span className="flex items-center gap-2 text-sm text-site-cream/60">
                  <MapPin className="h-4 w-4" /> {site.address}
                </span>
              )}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ---------- Highlights ---------- */}
      {site.highlights.length > 0 && (
        <section className="border-t border-site-cream/10 bg-site-graphite py-24 md:py-28">
          <div className="mx-auto max-w-7xl px-5 md:px-10">
            <Reveal>
              <Eyebrow className="text-[var(--shop-primary)]">Diferenciais</Eyebrow>
              <h2 className="mt-5 max-w-2xl font-display text-4xl font-light md:text-5xl">Por que escolher a {site.name}</h2>
            </Reveal>
            <div className="mt-14 grid gap-px bg-site-cream/10 sm:grid-cols-2 lg:grid-cols-3">
              {site.highlights.map((h, i) => (
                <Reveal key={i} delay={i * 90} className="bg-site-ink p-8 transition-colors duration-500 hover:bg-site-espresso">
                  <span className="font-display text-5xl text-[var(--shop-primary)]">{String(i + 1).padStart(2, "0")}</span>
                  <h3 className="mt-6 font-display text-2xl font-light">{h.title}</h3>
                  {h.text && <p className="mt-3 leading-relaxed text-site-cream/70">{h.text}</p>}
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---------- Services ---------- */}
      <section id="servicos" className="relative isolate scroll-mt-20 overflow-hidden bg-site-ink py-24 md:py-36">
        <img src={toolsDefault} alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-[0.12]" />
        <div className="mx-auto max-w-7xl px-5 md:px-10">
          <Reveal className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <Eyebrow className="text-[var(--shop-primary)]">Serviços & valores</Eyebrow>
              <h2 className="mt-5 font-display text-4xl font-light md:text-6xl">Nosso menu</h2>
            </div>
            <BookingButton shop={site} variant="outline" className="text-site-cream" />
          </Reveal>
          {site.services.length > 0 ? (
            <div className="mt-16 grid gap-x-20 md:grid-cols-2">
              {site.services.map((s, i) => (
                <Reveal key={`${s.name}-${i}`} delay={(i % 6) * 70} className="group border-b border-site-cream/10 py-7">
                  <div className="flex items-baseline gap-4">
                    <h3 className="font-display text-2xl font-medium transition-colors group-hover:text-[var(--shop-primary)]">{s.name}</h3>
                    <span className="mb-1.5 flex-1 border-b border-dotted border-site-cream/25" />
                    <span className="font-display text-2xl text-[var(--shop-primary)]">{brl(s.price_cents)}</span>
                  </div>
                  <div className="mt-2 flex items-start justify-between gap-6 text-sm text-site-cream/60">
                    <p>{s.description}</p>
                    {s.duration_min ? <span className="flex shrink-0 items-center gap-1.5"><Clock className="h-3.5 w-3.5" /> {s.duration_min} min</span> : null}
                  </div>
                </Reveal>
              ))}
            </div>
          ) : (
            <p className="mt-12 max-w-lg text-lg text-site-cream/70">Consulte nossos serviços e valores diretamente com a barbearia — fale com a gente pelo contato abaixo.</p>
          )}
        </div>
      </section>

      {/* ---------- Team ---------- */}
      {site.team.length > 0 && (
        <section id="equipe" className="scroll-mt-20 bg-site-espresso py-24 md:py-36">
          <div className="mx-auto max-w-7xl px-5 md:px-10">
            <Reveal>
              <Eyebrow className="text-[var(--shop-primary)]">Equipe</Eyebrow>
              <h2 className="mt-5 font-display text-4xl font-light md:text-6xl">Mestres da tesoura</h2>
            </Reveal>
            <div
              className={cn(
                "mt-16 grid grid-cols-2 gap-4 md:gap-6",
                site.team.length === 1 && "max-w-sm grid-cols-1",
                site.team.length === 2 && "max-w-3xl",
                site.team.length % 3 === 0 && site.team.length % 4 !== 0 && "lg:grid-cols-3",
                site.team.length > 3 && (site.team.length % 3 !== 0 || site.team.length % 4 === 0) && "lg:grid-cols-4",
              )}
            >
              {site.team.map((t, i) => (
                <Reveal key={t.id} delay={(i % 4) * 100}>
                  <figure className="group relative aspect-[3/4] overflow-hidden bg-site-graphite">
                    {t.photoUrl ? (
                      <img src={t.photoUrl} alt={t.name} loading="lazy" className="h-full w-full object-cover grayscale-[0.7] transition-all duration-700 group-hover:scale-105 group-hover:grayscale-0" />
                    ) : (
                      <Monogram name={t.name} className="h-full w-full text-5xl" />
                    )}
                    <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-site-ink via-site-ink/70 to-transparent p-4 pt-16 md:p-6 md:pt-20">
                      <p className="font-display text-xl font-semibold md:text-2xl">{t.name}</p>
                      {t.role && <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.25em] text-[var(--shop-primary)] md:text-xs">{t.role}</p>}
                    </figcaption>
                  </figure>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---------- Gallery ---------- */}
      {site.gallery.length > 0 && (
        <section id="galeria" className="scroll-mt-20 border-t border-site-cream/10 bg-site-ink py-24 md:py-32">
          <div className="mx-auto max-w-7xl px-5 md:px-10">
            <Reveal className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <Eyebrow className="text-[var(--shop-primary)]">Galeria</Eyebrow>
                <h2 className="mt-5 font-display text-4xl font-light md:text-6xl">Cortes que falam por si</h2>
              </div>
              <p className="max-w-sm text-site-cream/60">Toque em uma foto para ampliar.</p>
            </Reveal>
            <div className="mt-14 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {site.gallery.map((g, i) => (
                <Reveal key={g.id} delay={(i % 3) * 90} className="min-w-0">
                  <button onClick={() => setLightbox(i)} className="group relative block w-full overflow-hidden" aria-label={g.caption || `Ampliar foto ${i + 1}`}>
                    <img src={g.url} alt={g.caption || `Foto ${i + 1} da ${site.name}`} loading="lazy" className="aspect-square w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                    {g.caption && (
                      <span className="absolute inset-x-0 bottom-0 translate-y-full bg-gradient-to-t from-site-ink/90 to-transparent p-4 text-left text-sm text-site-cream transition-transform duration-500 group-hover:translate-y-0">
                        {g.caption}
                      </span>
                    )}
                  </button>
                </Reveal>
              ))}
            </div>
          </div>
          <Dialog open={lightbox !== null} onOpenChange={(o) => !o && setLightbox(null)}>
            <DialogContent className="max-w-5xl border-none bg-site-ink p-2 text-site-cream">
              <DialogTitle className="sr-only">{lightbox !== null ? site.gallery[lightbox]?.caption || "Foto" : "Foto"}</DialogTitle>
              {lightbox !== null && site.gallery[lightbox] && (
                <figure>
                  <img src={site.gallery[lightbox].url} alt={site.gallery[lightbox].caption} className="max-h-[80vh] w-full object-contain" />
                  {site.gallery[lightbox].caption && <figcaption className="p-3 text-sm text-site-cream/70">{site.gallery[lightbox].caption}</figcaption>}
                </figure>
              )}
            </DialogContent>
          </Dialog>
        </section>
      )}

      {/* ---------- CTA band ---------- */}
      <section className="relative isolate overflow-hidden py-28 text-center md:py-40">
        <img src={site.gallery[0]?.url ?? heroDefault} alt="" loading="lazy" className="absolute inset-0 -z-20 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-site-ink/80" />
        <Reveal className="mx-auto max-w-3xl px-5">
          <Scissors className="mx-auto h-6 w-6 text-[var(--shop-primary)]" />
          <h2 className="mt-6 font-display text-4xl font-light leading-tight md:text-6xl">Seu próximo corte começa aqui.</h2>
          <p className="mx-auto mt-5 max-w-md text-site-cream/70">Reserve seu horário e venha viver a experiência {site.name}.</p>
          <BookingButton shop={site} className="mt-10" />
        </Reveal>
      </section>

      {/* ---------- Location & contact ---------- */}
      <section id="contato" className="scroll-mt-20 border-t border-site-cream/10 bg-site-graphite py-24 md:py-32">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 md:px-10 lg:grid-cols-12">
          <Reveal className="lg:col-span-7">
            <Eyebrow className="text-[var(--shop-primary)]">Localização</Eyebrow>
            <h2 className="mt-5 font-display text-4xl font-light md:text-5xl">Venha nos visitar</h2>
            <div className="mt-10 overflow-hidden bg-site-ink shadow-site">
              {mapsQuery ? (
                <iframe
                  title={`Mapa — ${site.name}`}
                  src={`https://maps.google.com/maps?q=${mapsQuery}&z=16&output=embed`}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="aspect-[4/3] w-full border-0 grayscale-[0.85] contrast-[1.05] md:aspect-[16/10]"
                />
              ) : (
                <img src={toolsDefault} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" />
              )}
            </div>
            {mapsQuery && (
              <a href={`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.16em] text-[var(--shop-primary)] hover:text-site-cream">
                Como chegar <ArrowUpRight className="h-4 w-4" />
              </a>
            )}
          </Reveal>

          <Reveal delay={150} className="space-y-8 lg:col-span-5 lg:pt-24">
            <div className="border border-site-cream/10 bg-site-ink p-8">
              <h3 className="font-display text-2xl font-light">Contato</h3>
              <ul className="mt-6 space-y-4 text-sm">
                {site.address && (
                  <li className="flex gap-3"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--shop-primary)]" /> {site.address}</li>
                )}
                {site.whatsapp && (
                  <li>
                    <a href={whatsappLink(site.whatsapp)} target="_blank" rel="noreferrer" className="flex gap-3 hover:text-[var(--shop-primary)]">
                      <MessageCircle className="h-4 w-4 shrink-0 text-[var(--shop-primary)]" /> WhatsApp {formatPhone(site.whatsapp)}
                    </a>
                  </li>
                )}
                {site.phone && (
                  <li>
                    <a href={`tel:+55${site.phone.length > 11 ? site.phone.slice(2) : site.phone}`} className="flex gap-3 hover:text-[var(--shop-primary)]">
                      <Phone className="h-4 w-4 shrink-0 text-[var(--shop-primary)]" /> {formatPhone(site.phone)}
                    </a>
                  </li>
                )}
                {site.email && (
                  <li>
                    <a href={`mailto:${site.email}`} className="flex gap-3 break-all hover:text-[var(--shop-primary)]">
                      <Mail className="h-4 w-4 shrink-0 text-[var(--shop-primary)]" /> {site.email}
                    </a>
                  </li>
                )}
                {!site.address && !site.whatsapp && !site.phone && !site.email && (
                  <li className="text-site-cream/60">Informações de contato em breve.</li>
                )}
              </ul>
              {site.social.length > 0 && (
                <div className="mt-6 flex gap-2 border-t border-site-cream/10 pt-6">
                  {site.social.map((s) => (
                    <a key={s.network} href={s.url} target="_blank" rel="noreferrer" aria-label={SOCIAL_LABEL[s.network]} className="grid h-10 w-10 place-items-center bg-site-graphite text-site-cream transition-colors hover:bg-[var(--shop-primary)] hover:text-[var(--shop-primary-fg)]">
                      <SocialIcon network={s.network} />
                    </a>
                  ))}
                </div>
              )}
            </div>

            {site.hours.length > 0 && (
              <div className="bg-site-ink p-8 text-site-cream shadow-site">
                <h3 className="flex items-center gap-2 font-display text-2xl font-light">
                  <Clock className="h-5 w-5 text-[var(--shop-primary)]" /> Horários
                </h3>
                <dl className="mt-6 divide-y divide-site-cream/10 text-sm">
                  {site.hours.map((h) => (
                    <div key={h.weekday} className="flex justify-between py-2.5">
                      <dt className="text-site-cream/60">{WEEKDAYS[h.weekday]}</dt>
                      <dd className={h.closed ? "text-site-cream/40" : ""}>
                        {h.closed || !h.opens_at || !h.closes_at ? "Fechado" : `${h.opens_at.slice(0, 5)} – ${h.closes_at.slice(0, 5)}`}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </Reveal>
        </div>
      </section>

      {/* ---------- Footer ---------- */}
      <footer className="bg-site-ink pt-20 text-site-cream">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 md:grid-cols-12 md:px-10">
          <div className="md:col-span-5">
            <div className="flex items-center gap-3">
              {site.logoUrl ? (
                <img src={site.logoUrl} alt="" className="h-12 w-12 rounded-full object-cover" />
              ) : (
                <Monogram name={site.name} className="h-12 w-12 rounded-full" />
              )}
              <span className="font-display text-2xl font-semibold">{site.name}</span>
            </div>
            <p className="mt-5 max-w-sm font-display text-lg text-site-cream/60">{site.tagline}</p>
          </div>
          <div className="md:col-span-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[var(--shop-primary)]">Navegação</p>
            <ul className="mt-5 space-y-3 text-sm text-site-cream/70">
              {nav.map((n) => (
                <li key={n.href}><a href={n.href} className="hover:text-site-cream">{n.label}</a></li>
              ))}
            </ul>
          </div>
          <div className="md:col-span-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[var(--shop-primary)]">Agende</p>
            <p className="mt-5 text-sm text-site-cream/70">{site.address}</p>
            <BookingButton shop={site} variant="outline" className="mt-6" />
            {site.social.length > 0 && (
              <div className="mt-6 flex gap-2">
                {site.social.map((s) => (
                  <a key={s.network} href={s.url} target="_blank" rel="noreferrer" aria-label={SOCIAL_LABEL[s.network]} className="grid h-10 w-10 place-items-center border border-site-cream/15 transition-colors hover:border-[var(--shop-primary)] hover:text-[var(--shop-primary)]">
                    <SocialIcon network={s.network} />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="mx-auto mt-16 flex max-w-7xl flex-col gap-2 border-t border-site-cream/10 px-5 py-6 text-xs text-site-cream/40 md:flex-row md:justify-between md:px-10">
          <span>© {year} {site.name}. Todos os direitos reservados.</span>
          <span>Site criado com BarberPro</span>
        </div>
      </footer>

      {/* ---------- Mobile booking bar ---------- */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-site-cream/10 bg-site-ink/95 p-3 backdrop-blur-md md:hidden">
        <BookingButton shop={site} className="flex-1 py-3.5" />
        {site.phone && (
          <a href={`tel:+55${site.phone.length > 11 ? site.phone.slice(2) : site.phone}`} aria-label="Ligar para a barbearia" className="grid w-14 place-items-center border border-site-cream/20">
            <Phone className="h-5 w-5" />
          </a>
        )}
      </div>
    </div>
  );
}
