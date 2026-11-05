import { useRef, useState } from "react";
import { ImagePlus, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useLogoUrl } from "@/features/barbershops/api";
import { cn } from "@/lib/utils";
import { uploadSiteImage } from "../api";

/** Uploads straight to the shop's storage folder and hands back the stored path. */
export function ImageField({
  shopId,
  kind,
  value,
  onChange,
  label,
  hint,
  fallbackSrc,
  className,
  aspect = "aspect-video",
}: {
  shopId: string;
  kind: string;
  value: string | null;
  onChange: (path: string | null) => void;
  label: string;
  hint?: string;
  fallbackSrc?: string;
  className?: string;
  aspect?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const { data: url } = useLogoUrl(value);
  const src = value ? url : fallbackSrc;

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      onChange(await uploadSiteImage(shopId, file, kind));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao enviar a imagem.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={cn("space-y-2", className)}>
      <p className="text-sm font-medium">{label}</p>
      <div className={cn("relative overflow-hidden rounded-lg border border-border bg-muted", aspect)}>
        {src ? (
          <img src={src} alt={label} className="h-full w-full object-cover" />
        ) : (
          <div className="grid h-full w-full place-items-center text-muted-foreground">
            <ImagePlus className="h-6 w-6" />
          </div>
        )}
        {!value && fallbackSrc && (
          <span className="absolute left-2 top-2 rounded bg-background/90 px-2 py-0.5 text-[11px] font-medium">Imagem padrão</span>
        )}
        {busy && (
          <div className="absolute inset-0 grid place-items-center bg-background/70">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
          {value ? <RefreshCw className="h-4 w-4" /> : <ImagePlus className="h-4 w-4" />}
          {value ? "Trocar" : "Enviar foto"}
        </Button>
        {value && (
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => onChange(null)}>
            <Trash2 className="h-4 w-4" /> Remover
          </Button>
        )}
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pick} aria-label={`${label}: escolher arquivo`} />
    </div>
  );
}
