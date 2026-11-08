import { createFileRoute, redirect } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { siteEditorQuery } from "@/features/site/api";
import { SiteEditor } from "@/features/site/components/site-editor";

export const Route = createFileRoute("/_authenticated/painel/$shopId/site")({
  beforeLoad: ({ context, params }) => {
    if (!context.isOwner) throw redirect({ to: "/painel/$shopId/agenda", params });
  },
  head: () => ({ meta: [{ title: "Personalização do Site — BarberPro" }, { name: "robots", content: "noindex" }] }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(siteEditorQuery(params.shopId)),
  component: SitePage,
});

function SitePage() {
  const { shopId } = Route.useParams();
  const { data } = useSuspenseQuery(siteEditorQuery(shopId));
  // Remount the form when the server copy changes identity (e.g. after publish/discard).
  return <SiteEditor key={`${data.publishedAt ?? "never"}-${data.hasDraft}`} data={data} />;
}
