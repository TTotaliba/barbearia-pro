import { useMemo, type CSSProperties, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Scissors } from "lucide-react";
import { readableForeground } from "@/features/site/model";

const FG = { dark: "var(--site-ink)", light: "var(--site-cream)" } as const;

/** Frame for the public booking pages, in the shop's own colors (same look as its site). */
export function BookingShell({
  shop,
  children,
}: {
  shop: { name: string; slug: string; logoUrl: string | null; primaryColor: string; secondaryColor: string };
  children: ReactNode;
}) {
  const vars = useMemo(
    () =>
      ({
        "--shop-primary": shop.primaryColor,
        "--shop-primary-fg": FG[readableForeground(shop.primaryColor)],
        "--shop-secondary": shop.secondaryColor,
        "--shop-secondary-fg": FG[readableForeground(shop.secondaryColor)],
      }) as CSSProperties,
    [shop.primaryColor, shop.secondaryColor],
  );
  return (
    <div style={vars} className="min-h-screen bg-site-ink font-sans text-site-cream antialiased">
      <header className="border-b border-site-cream/10 bg-[var(--shop-secondary)] text-[var(--shop-secondary-fg)]">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-4">
          <Link to="/$slug" params={{ slug: shop.slug }} className="flex min-w-0 items-center gap-3">
            {shop.logoUrl ? (
              <img src={shop.logoUrl} alt={`Logotipo ${shop.name}`} className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-[var(--shop-primary)]" />
            ) : (
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--shop-primary)] text-[var(--shop-primary-fg)]">
                <Scissors className="h-4 w-4" />
              </span>
            )}
            <span className="truncate font-display text-lg font-semibold">{shop.name}</span>
          </Link>
          <Link to="/$slug" params={{ slug: shop.slug }} className="flex shrink-0 items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] opacity-75 hover:opacity-100">
            <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">Voltar ao site</span>
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-24 pt-8 md:pt-12">{children}</main>
    </div>
  );
}

export function StepTitle({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-6">
      <p className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.3em] text-[var(--shop-primary)]">
        <span className="h-px w-8 bg-[var(--shop-primary)]" />
        {eyebrow}
      </p>
      <h1 className="mt-3 font-display text-3xl font-semibold md:text-4xl">{title}</h1>
      {children && <p className="mt-2 text-sm text-site-cream/65">{children}</p>}
    </div>
  );
}
