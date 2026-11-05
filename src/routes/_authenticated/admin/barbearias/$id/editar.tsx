import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { adminShopQuery, removeShopLogo, updateShop, uploadShopLogo } from "@/features/barbershops/api";
import { shopFieldsSchema, type CreateBarbershopInput } from "@/features/barbershops/schemas";
import { BarbershopForm, type LogoChange } from "@/features/barbershops/components/barbershop-form";

export const Route = createFileRoute("/_authenticated/admin/barbearias/$id/editar")({
  head: () => ({ meta: [{ title: "Editar barbearia — Superadmin BarberPro" }, { name: "robots", content: "noindex" }] }),
  loader: async ({ context, params }) => {
    const detail = await context.queryClient.ensureQueryData(adminShopQuery(params.id));
    if (!detail) throw notFound();
  },
  component: EditShop,
});

function EditShop() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(adminShopQuery(id));
  const navigate = useNavigate();
  const qc = useQueryClient();

  const mutation = useMutation({
    mutationFn: async ({ values, logo }: { values: CreateBarbershopInput; logo: LogoChange }) => {
      await updateShop(id, shopFieldsSchema.parse(values));
      const current = data?.settings?.logo_url ?? null;
      if (logo.file) await uploadShopLogo(id, logo.file, current);
      else if (logo.remove && current) await removeShopLogo(id, current);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "barbershops"] });
      toast.success("Barbearia atualizada.");
      navigate({ to: "/admin/barbearias/$id", params: { id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!data) return null;
  const { shop, settings } = data;

  return (
    <div className="space-y-6">
      <Link to="/admin/barbearias/$id" params={{ id }} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> {shop.name}
      </Link>
      <h1 className="text-4xl font-semibold">Editar barbearia</h1>
      <BarbershopForm
        mode="edit"
        currentLogoPath={settings?.logo_url}
        defaultValues={{
          name: shop.name,
          slug: shop.slug,
          status: shop.status,
          address: shop.address ?? "",
          phone: shop.phone ?? "",
          whatsapp: shop.whatsapp ?? "",
          email: shop.email ?? "",
        }}
        submitting={mutation.isPending}
        submitLabel="Salvar alterações"
        onSubmit={(values, logo) => mutation.mutate({ values, logo })}
        footer={
          <Button type="button" variant="ghost" asChild>
            <Link to="/admin/barbearias/$id" params={{ id }}>Cancelar</Link>
          </Button>
        }
      />
    </div>
  );
}
