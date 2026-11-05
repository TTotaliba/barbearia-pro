import { cn } from "@/lib/utils";
import { useLogoUrl } from "../api";

export function ShopLogo({ path, name, className }: { path?: string | null | undefined; name: string; className?: string | undefined }) {
  const { data: url } = useLogoUrl(path);
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span className={cn("grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-ink text-sm font-semibold text-accent", className)}>
      {url ? <img src={url} alt={`Logotipo ${name}`} className="h-full w-full object-cover" /> : initials || "B"}
    </span>
  );
}
