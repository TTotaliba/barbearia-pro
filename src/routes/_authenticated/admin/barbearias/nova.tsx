import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { createBarbershop } from "@/features/barbershops/barbershops.functions";
import { uploadShopLogo } from "@/features/barbershops/api";
import { createBarbershopSchema, type CreateBarbershopInput } from "@/features/barbershops/schemas";
import { BarbershopForm, type LogoChange } from "@/features/barbershops/components/barbershop-form";

export const Route = createFileRoute("/_authenticated/admin/barbearias/nova")({
  head: () => ({ meta: [{ title: "Nova barbearia — Superadmin BarberPro" }, { name: "robots", content: "noindex" }] }),
  component: NewShop,
});

function NewShop() {
  const create = useServerFn(createBarbershop);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const mutation = useMutation({
    mutationFn: async ({ values, logo }: { values: CreateBarbershopInput; logo: LogoChange }) => {
      const shop = createBarbershopSchema.parse(values);
      const res = await create({ data: { shop, origin: window.location.origin } });
      let logoFailed = false;
      if (logo.file) {
        try {
          await uploadShopLogo(res.id, logo.file);
        } catch {
          logoFailed = true;
        }
      }
      return { ...res, logoFailed };
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["admin", "barbershops"] });
      toast.success(
        res.invited
          ? `Barbearia criada. Convite enviado para ${res.ownerEmail}.`
          : `Barbearia criada e associada à conta existente de ${res.ownerEmail}.`,
      );
      if (res.logoFailed) toast.error("Não foi possível enviar o logotipo. Tente novamente na edição.");
      navigate({ to: "/admin/barbearias/$id", params: { id: res.id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <Link to="/admin/barbearias" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Barbearias
      </Link>
      <div>
        <h1 className="text-4xl font-semibold">Nova barbearia</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Criamos a estrutura, as configurações iniciais e o horário padrão (seg–sáb, 9h às 19h), e convidamos o proprietário.
        </p>
      </div>
      <BarbershopForm
        mode="create"
        submitting={mutation.isPending}
        submitLabel="Cadastrar barbearia"
        onSubmit={(values, logo) => mutation.mutate({ values, logo })}
      />
    </div>
  );
}
