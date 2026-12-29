import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import { ArrowLeft, Eye, Rocket } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { publishSite, sitePreviewQuery } from "@/features/site/api";
import { SiteTemplate } from "@/features/site/components/site-template";

export const Route = createFileRoute("/_authenticated/painel/$shopId/previa")({
  beforeLoad: ({ context, params }) => {
    if (!context.isOwner) throw redirect({ to: "/painel/$shopId/agenda", params });
  },
  staticData: { bare: true },
  // embed: shown inside the site assistant, which has its own publish button.
  validateSearch: (search: Record<string, unknown>): { embed?: true } =>
    search["embed"] === true || search["embed"] === "true" ? { embed: true } : {},
  head: () => ({ meta: [{ title: "Prévia do site — BarberPro" }, { name: "robots", content: "noindex" }] }),
  loader: ({ context, params }) => context.queryClient.fetchQuery(sitePreviewQuery(params.shopId)),
  component: PreviewPage,
});

function PreviewPage() {
  const { shopId } = Route.useParams();
  const { embed } = Route.useSearch();
  const qc = useQueryClient();
  const { data } = useSuspenseQuery(sitePreviewQuery(shopId));
  const publish = useMutation({
    mutationFn: () => publishSite(shopId),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["site-preview", shopId] }),
        qc.invalidateQueries({ queryKey: ["site-editor", shopId] }),
        qc.invalidateQueries({ queryKey: ["access"] }),
      ]);
      toast.success("Site publicado! As alterações já estão no ar.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (embed) return <SiteTemplate site={data.site} />;

  return (
    <div style={{ "--site-top": "56px" } as CSSProperties}>
      <div className="fixed inset-x-0 top-0 z-50 flex h-14 items-center justify-between gap-3 bg-sidebar px-4 text-sidebar-foreground shadow-soft">
        <Button asChild size="sm" variant="ghost" className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground">
          <Link to="/painel/$shopId/site" params={{ shopId }}>
            <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">Voltar ao editor</span>
          </Link>
        </Button>
        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-sidebar-primary">
          <Eye className="h-4 w-4" /> {data.hasDraft ? "Prévia · não publicada" : "Prévia · versão publicada"}
        </span>
        <Button size="sm" disabled={!data.hasDraft || publish.isPending} onClick={() => publish.mutate()} className="bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary/90">
          <Rocket className="h-4 w-4" /> <span className="hidden sm:inline">{publish.isPending ? "Publicando…" : "Publicar"}</span>
        </Button>
      </div>
      <div className="pt-14">
        <SiteTemplate site={data.site} />
      </div>
    </div>
  );
}
