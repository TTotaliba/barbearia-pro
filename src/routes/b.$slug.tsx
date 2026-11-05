import { createFileRoute, redirect } from "@tanstack/react-router";

// Old public address (/b/<slug>) permanently moved to /<slug>.
export const Route = createFileRoute("/b/$slug")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/$slug", params: { slug: params.slug }, statusCode: 301 });
  },
});
