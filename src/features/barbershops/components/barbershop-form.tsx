import { useEffect, useRef, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { createBarbershopSchema, shopFieldsSchema, slugify, LOGO_TYPES, formatPhone } from "../schemas";
import type { CreateBarbershopInput } from "../schemas";
import { useLogoUrl, validateLogo } from "../api";

export interface LogoChange {
  file: File | null;
  remove: boolean;
}

interface Props {
  mode: "create" | "edit";
  defaultValues?: Partial<CreateBarbershopInput> | undefined;
  currentLogoPath?: string | null | undefined;
  submitting: boolean;
  submitLabel: string;
  onSubmit: (values: CreateBarbershopInput, logo: LogoChange) => void;
  footer?: ReactNode | undefined;
}

const empty: CreateBarbershopInput = {
  name: "",
  slug: "",
  status: "active",
  address: "",
  phone: "",
  whatsapp: "",
  email: "",
  ownerName: "",
  ownerEmail: "",
};

export function BarbershopForm({ mode, defaultValues, currentLogoPath, submitting, submitLabel, onSubmit, footer }: Props) {
  const schema = mode === "create" ? createBarbershopSchema : shopFieldsSchema;
  const form = useForm<CreateBarbershopInput>({
    // Edit mode validates only shop fields; owner fields are ignored.
    resolver: zodResolver(schema as typeof createBarbershopSchema),
    defaultValues: {
      ...empty,
      ...defaultValues,
      phone: formatPhone(defaultValues?.phone),
      whatsapp: formatPhone(defaultValues?.whatsapp),
    },
  });
  const { register, handleSubmit, setValue, watch, formState } = form;
  const errors = formState.errors;
  const slugTouched = useRef(mode === "edit");
  const name = watch("name");
  const status = watch("status");

  useEffect(() => {
    if (!slugTouched.current) setValue("slug", slugify(name ?? ""), { shouldValidate: formState.isSubmitted });
  }, [name, setValue, formState.isSubmitted]);

  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const { data: currentUrl } = useLogoUrl(removeLogo ? null : currentLogoPath);

  useEffect(() => {
    if (!logoFile) return setPreview(null);
    const url = URL.createObjectURL(logoFile);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  function pickLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const err = validateLogo(file);
    setLogoError(err);
    if (!err) {
      setLogoFile(file);
      setRemoveLogo(false);
    }
  }

  const shownLogo = preview ?? currentUrl ?? null;

  return (
    <form
      noValidate
      onSubmit={handleSubmit((v) => onSubmit(v, { file: logoFile, remove: removeLogo && !logoFile }))}
      className="space-y-8"
    >
      <Section title="Estabelecimento" description="Dados exibidos no painel e no site público da barbearia.">
        <div className="flex items-center gap-4 sm:col-span-2">
          <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-border bg-muted">
            {shownLogo ? (
              <img src={shownLogo} alt="Logotipo" className="h-full w-full object-cover" />
            ) : (
              <ImagePlus className="h-6 w-6 text-muted-foreground" />
            )}
          </div>
          <div className="space-y-1">
            <Label>Logotipo <span className="font-normal text-muted-foreground">(opcional)</span></Label>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" asChild>
                <label className="cursor-pointer">
                  {shownLogo ? "Trocar imagem" : "Enviar imagem"}
                  <input type="file" accept={LOGO_TYPES.join(",")} className="sr-only" onChange={pickLogo} />
                </label>
              </Button>
              {shownLogo && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setLogoFile(null);
                    setRemoveLogo(!!currentLogoPath);
                  }}
                >
                  <Trash2 className="h-4 w-4" /> Remover
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">PNG, JPG ou WEBP, até 2 MB.</p>
            {logoError && <p className="text-xs text-destructive">{logoError}</p>}
          </div>
        </div>

        <Field label="Nome do estabelecimento" id="f-name" error={errors.name?.message} className="sm:col-span-2">
          <Input id="f-name" {...register("name")} placeholder="Ex.: Barbearia do Centro" maxLength={120} />
        </Field>

        <Field
          label="Identificador (slug)"
          id="f-slug" error={errors.slug?.message}
          hint="Usado no endereço do site público: /b/identificador"
        >
          <div className="flex items-center rounded-md border border-input bg-background focus-within:ring-1 focus-within:ring-ring">
            <span className="pl-3 text-sm text-muted-foreground">/b/</span>
            <input
              id="f-slug"
              {...register("slug", {
                onChange: (e) => {
                  slugTouched.current = true;
                  e.target.value = e.target.value.toLowerCase();
                },
              })}
              className="h-9 w-full bg-transparent px-1 text-sm outline-none"
              maxLength={50}
            />
          </div>
        </Field>

        <Field label="Status" error={errors.status?.message}>
          <div className="grid h-9 grid-cols-2 rounded-md border border-input p-0.5 text-sm">
            {(["active", "suspended"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setValue("status", s, { shouldDirty: true })}
                className={cn(
                  "rounded-[5px] font-medium transition-colors",
                  status === s ? (s === "active" ? "bg-primary text-primary-foreground" : "bg-destructive text-destructive-foreground") : "text-muted-foreground hover:bg-muted",
                )}
              >
                {s === "active" ? "Ativa" : "Suspensa"}
              </button>
            ))}
          </div>
        </Field>

        <Field label="Endereço" id="f-address" error={errors.address?.message} className="sm:col-span-2">
          <Input id="f-address" {...register("address")} placeholder="Rua, número, bairro, cidade - UF" maxLength={300} />
        </Field>
        <Field label="Telefone" id="f-phone" error={errors.phone?.message}>
          <Input id="f-phone" {...register("phone")} inputMode="tel" placeholder="(11) 3333-4444" />
        </Field>
        <Field label="WhatsApp" id="f-whatsapp" error={errors.whatsapp?.message}>
          <Input id="f-whatsapp" {...register("whatsapp")} inputMode="tel" placeholder="(11) 98765-4321" />
        </Field>
        <Field label="E-mail do estabelecimento" id="f-email" error={errors.email?.message} className="sm:col-span-2">
          <Input id="f-email" {...register("email")} type="email" placeholder="contato@barbearia.com" />
        </Field>
      </Section>

      {mode === "create" && (
        <Section
          title="Proprietário"
          description="Ele receberá um e-mail para criar a própria senha e terá acesso apenas a esta barbearia, como Dono."
        >
          <Field label="Nome do proprietário" id="f-ownerName" error={errors.ownerName?.message}>
            <Input id="f-ownerName" {...register("ownerName")} maxLength={100} autoComplete="off" />
          </Field>
          <Field label="E-mail do proprietário" id="f-ownerEmail" error={errors.ownerEmail?.message}>
            <Input id="f-ownerEmail" {...register("ownerEmail")} type="email" autoComplete="off" />
          </Field>
        </Section>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {footer}
        <Button type="submit" disabled={submitting}>
          {submitting ? "Salvando..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-6 shadow-soft">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function Field({ id, label, error, hint, className, children }: { id?: string | undefined; label: string; error?: string | undefined; hint?: string | undefined; className?: string | undefined; children: ReactNode }) {
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
