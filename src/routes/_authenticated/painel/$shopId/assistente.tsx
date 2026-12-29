import { createFileRoute, redirect } from "@tanstack/react-router";
import { SiteAssistant } from "@/features/site/components/site-assistant";

export const Route = createFileRoute("/_authenticated/painel/$shopId/assistente")({
  beforeLoad: ({ context, params }) => {
    if (!context.isOwner) throw redirect({ to: "/painel/$shopId/agenda", params });
  },
  head: () => ({
    meta: [{ title: "Assistente do Site — BarberPro" }, { name: "robots", content: "noindex" }],
  }),
  component: AssistantPage,
});

function AssistantPage() {
  const { shopId } = Route.useParams();
  return <SiteAssistant key={shopId} shopId={shopId} />;
}
