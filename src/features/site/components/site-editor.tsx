import { useState, type ReactNode } from "react";
import { useFieldArray, useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, ExternalLink, Eye, ImagePlus, Loader2, Plus, Rocket, Save, Sparkles, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatPhone } from "@/features/barbershops/schemas";
import { formatDate } from "@/features/barbershops/api";
import heroDefault from "@/assets/site/hero-default.jpg";
import aboutDefault from "@/assets/site/about-default.jpg";
import { discardDraft, publishSite, saveDraft, uploadSiteImage, type SiteEditorData } from "../api";
import { DEFAULT_TAGLINE } from "../model";
import { draftFrom, HEX_RE, LIMITS, siteDraftSchema, type SiteDraft, type SiteDraftInput } from "../schemas";
import { ImageField } from "./image-field";
import { ServicesManager } from "./services-manager";
import { useLogoUrl } from "@/features/barbershops/api";

const PRESETS = [
  { name: "Ouro clássico", primary: "#c8a24a", secondary: "#1a1a1a" },
  { name: "Cobre", primary: "#c27a43", secondary: "#1c1512" },
  { name: "Madeira", primary: "#d2b48c", secondary: "#2a1d15" },
  { name: "Marfim", primary: "#e6d8b8", secondary: "#121212" },
  { name: "Verde inglês", primary: "#c8a24a", secondary: "#1d2a22" },
  { name: "Bordô", primary: "#d4a857", secondary: "#2b1418" },
];

const SUGGESTED_HIGHLIGHTS = [
  { title: "Profissionais experientes", text: "Técnica apurada em cortes clássicos e modernos." },
  { title: "Ambiente acolhedor", text: "Um espaço pensado para você relaxar enquanto cuida do visual." },
  { title: "Produtos selecionados", text: "Trabalhamos com produtos de qualidade para cabelo e barba." },
];

type Tab = "identidade" | "inicio" | "servicos" | "equipe" | "galeria" | "contato";
const TAB_OF: Record<string, Tab> = {
  name: "identidade", tagline: "identidade", logo_url: "identidade", primary_color: "identidade", secondary_color: "identidade",
  hero_image: "inicio", about_title: "inicio", about_text: "inicio", about_image: "inicio", highlights: "inicio",
  team: "equipe", gallery: "galeria",
  address: "contato", phone: "contato", whatsapp: "contato", email: "contato", social: "contato",
};

function toInput(d: SiteDraft): SiteDraftInput {
  return { ...d, phone: formatPhone(d.phone), whatsapp: formatPhone(d.whatsapp) };
}

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string | undefined; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function Card({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-6 shadow-soft">
      <h2 className="text-lg font-semibold">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

function ColorField({ id, label, value, onChange, error }: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string | undefined }) {
  return (
    <Field id={id} label={label} error={error}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label}: seletor`}
          value={HEX_RE.test(value) ? value : "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 w-12 cursor-pointer rounded-md border border-input bg-background p-1"
        />
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value.trim())} maxLength={7} className="w-32 font-mono uppercase" />
      </div>
    </Field>
  );
}

export function SiteEditor({ data }: { data: SiteEditorData }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("identidade");
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [galleryBusy, setGalleryBusy] = useState(false);

  const form = useForm<SiteDraftInput, unknown, SiteDraft>({
    resolver: zodResolver(siteDraftSchema),
    defaultValues: toInput(draftFrom(data.identity, data.publishedRaw, data.draftRaw)),
  });
  const { register, watch, setValue, formState, control } = form;
  const errors = formState.errors;
  const isDirty = formState.isDirty;
  const highlights = useFieldArray({ control, name: "highlights" });
  const team = useFieldArray({ control, name: "team", keyName: "_key" });
  const gallery = useFieldArray({ control, name: "gallery", keyName: "_key" });
  const set = <K extends keyof SiteDraftInput>(k: K, v: SiteDraftInput[K]) => setValue(k, v as never, { shouldDirty: true, shouldValidate: formState.isSubmitted });

  useBlocker({
    shouldBlockFn: () => form.formState.isDirty && !window.confirm("Há alterações não salvas. Deseja sair mesmo assim?"),
    enableBeforeUnload: () => form.formState.isDirty,
  });

  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["site-editor", data.shopId] }),
      qc.invalidateQueries({ queryKey: ["site-preview", data.shopId] }),
    ]);
  };

  function onInvalid(errs: FieldErrors<SiteDraftInput>) {
    const first = Object.keys(errs)[0];
    if (first && TAB_OF[first]) setTab(TAB_OF[first]);
    toast.error("Revise os campos destacados antes de continuar.");
  }

  /** Saves the current form as the pending draft (does not touch the live site). */
  async function persist(values: SiteDraft) {
    await saveDraft(data.shopId, values);
    form.reset(toInput(values));
    await refresh();
  }

  const save = useMutation({
    mutationFn: persist,
    onSuccess: () => toast.success("Rascunho salvo. O site público só muda quando você publicar."),
    onError: (e: Error) => toast.error(e.message),
  });
  const preview = useMutation({
    mutationFn: async (values: SiteDraft) => {
      if (form.formState.isDirty) await persist(values);
    },
    onSuccess: () => navigate({ to: "/painel/$shopId/previa", params: { shopId: data.shopId } }),
    onError: (e: Error) => toast.error(e.message),
  });
  const publish = useMutation({
    mutationFn: async (values: SiteDraft) => {
      if (form.formState.isDirty || !data.hasDraft) await saveDraft(data.shopId, values);
      await publishSite(data.shopId);
      form.reset(toInput(values));
      await refresh();
      await qc.invalidateQueries({ queryKey: ["access"] });
    },
    onSuccess: () => {
      setConfirmPublish(false);
      toast.success("Site publicado! As alterações já estão no ar.");
    },
    onError: (e: Error) => {
      setConfirmPublish(false);
      toast.error(e.message);
    },
  });
  const discard = useMutation({
    mutationFn: async () => {
      await discardDraft(data.shopId);
      form.reset(toInput(draftFrom(data.identity, data.publishedRaw, null)));
      await refresh();
    },
    onSuccess: () => toast.success("Rascunho descartado. Voltamos para a versão publicada."),
    onError: (e: Error) => toast.error(e.message),
  });

  async function addGalleryPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const room = LIMITS.gallery - gallery.fields.length;
    if (files.length > room) toast.warning(`A galeria aceita até ${LIMITS.gallery} fotos. ${Math.max(room, 0)} serão adicionadas.`);
    setGalleryBusy(true);
    try {
      for (const file of files.slice(0, Math.max(room, 0))) {
        const path = await uploadSiteImage(data.shopId, file, "gallery");
        gallery.append({ id: crypto.randomUUID(), path, caption: "" });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao enviar a foto.");
    } finally {
      setGalleryBusy(false);
    }
  }

  const busy = save.isPending || preview.isPending || publish.isPending || discard.isPending;
  const pending = isDirty || data.hasDraft;
  const primary = watch("primary_color");
  const secondary = watch("secondary_color");

  return (
    <div className="space-y-6">
      {/* Header + actions */}
      <div className="sticky top-0 z-20 -mx-6 border-b border-border bg-background/95 px-6 py-4 backdrop-blur md:-mx-10 md:px-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold md:text-3xl">Personalização do Site</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {pending ? (
                <Badge variant="secondary" className="bg-accent/20 text-accent-foreground">
                  {isDirty ? "Alterações não salvas" : "Rascunho não publicado"}
                </Badge>
              ) : (
                <Badge variant="secondary">Tudo publicado</Badge>
              )}
              {data.publishedAt && <span>Última publicação: {formatDate(data.publishedAt)}</span>}
              <a href={`/${data.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
                /{data.slug} <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {data.hasDraft && !isDirty && (
              <Button type="button" variant="ghost" disabled={busy} onClick={() => discard.mutate()}>
                <Undo2 className="h-4 w-4" /> Descartar rascunho
              </Button>
            )}
            <Button type="button" variant="outline" disabled={busy || !isDirty} onClick={form.handleSubmit((v) => save.mutate(v), onInvalid)}>
              {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar rascunho
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={form.handleSubmit((v) => preview.mutate(v), onInvalid)}>
              {preview.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />} Pré-visualizar
            </Button>
            <Button type="button" disabled={busy || !pending} onClick={form.handleSubmit(() => setConfirmPublish(true), onInvalid)}>
              <Rocket className="h-4 w-4" /> Publicar
            </Button>
          </div>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="identidade">Identidade</TabsTrigger>
          <TabsTrigger value="inicio">Página inicial</TabsTrigger>
          <TabsTrigger value="servicos">Serviços</TabsTrigger>
          <TabsTrigger value="equipe">Equipe</TabsTrigger>
          <TabsTrigger value="galeria">Galeria</TabsTrigger>
          <TabsTrigger value="contato">Contato e redes</TabsTrigger>
        </TabsList>

        {/* ---------- Identidade ---------- */}
        <TabsContent value="identidade" className="mt-6 space-y-6">
          <Card title="Nome e slogan">
            <Field id="name" label="Nome da barbearia" error={errors.name?.message}>
              <Input id="name" {...register("name")} />
            </Field>
            <Field id="tagline" label="Slogan" error={errors.tagline?.message} hint={`Aparece abaixo do nome no banner. Se ficar vazio: “${DEFAULT_TAGLINE}”`}>
              <Input id="tagline" placeholder={DEFAULT_TAGLINE} {...register("tagline")} />
            </Field>
          </Card>

          <Card title="Logotipo" description="Exibido no topo e no rodapé do site. Sem logotipo, usamos as iniciais da barbearia.">
            <ImageField
              shopId={data.shopId}
              kind="logo"
              label="Logotipo"
              aspect="aspect-square w-32"
              value={watch("logo_url") ?? null}
              onChange={(p) => set("logo_url", p)}
              hint="PNG com fundo transparente fica melhor."
            />
          </Card>

          <Card title="Cores" description="A cor principal destaca botões e detalhes; a secundária é o fundo do banner e do topo.">
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => {
                    set("primary_color", p.primary);
                    set("secondary_color", p.secondary);
                  }}
                  className="flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-xs transition-colors hover:bg-muted"
                >
                  <span className="flex">
                    <span className="h-4 w-4 rounded-full border border-border" style={{ background: p.secondary }} />
                    <span className="-ml-1.5 h-4 w-4 rounded-full border border-border" style={{ background: p.primary }} />
                  </span>
                  {p.name}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-8">
              <ColorField id="primary_color" label="Cor principal" value={primary} onChange={(v) => set("primary_color", v)} error={errors.primary_color?.message} />
              <ColorField id="secondary_color" label="Cor secundária" value={secondary} onChange={(v) => set("secondary_color", v)} error={errors.secondary_color?.message} />
            </div>
            <ColorSample primary={primary} secondary={secondary} name={watch("name")} logo={watch("logo_url") ?? null} />
          </Card>
        </TabsContent>

        {/* ---------- Página inicial ---------- */}
        <TabsContent value="inicio" className="mt-6 space-y-6">
          <Card title="Banner principal" description="A primeira imagem que o cliente vê. Use uma foto horizontal de boa qualidade do seu espaço.">
            <ImageField
              shopId={data.shopId}
              kind="hero"
              label="Foto do banner"
              value={watch("hero_image") ?? null}
              onChange={(p) => set("hero_image", p)}
              fallbackSrc={heroDefault}
              hint="Sem foto própria, o site usa uma imagem padrão de barbearia."
            />
          </Card>

          <Card title="Sobre a barbearia">
            <Field id="about_title" label="Título" error={errors.about_title?.message} hint={`Se ficar vazio: “Conheça a ${watch("name")}”`}>
              <Input id="about_title" {...register("about_title")} />
            </Field>
            <Field id="about_text" label="Descrição" error={errors.about_text?.message} hint="Conte a história, o estilo e o que torna sua barbearia especial. Separe parágrafos com Enter.">
              <Textarea id="about_text" rows={6} {...register("about_text")} />
            </Field>
            <ImageField
              shopId={data.shopId}
              kind="about"
              label="Foto da seção Sobre"
              aspect="aspect-[4/5] w-48"
              value={watch("about_image") ?? null}
              onChange={(p) => set("about_image", p)}
              fallbackSrc={aboutDefault}
            />
          </Card>

          <Card title="Diferenciais" description={`Até ${LIMITS.highlights}. A seção só aparece no site quando houver pelo menos um.`}>
            {highlights.fields.length === 0 && (
              <Button type="button" variant="outline" onClick={() => SUGGESTED_HIGHLIGHTS.forEach((h) => highlights.append(h))}>
                <Sparkles className="h-4 w-4" /> Começar com sugestões editáveis
              </Button>
            )}
            {highlights.fields.map((f, i) => (
              <div key={f.id} className="grid gap-3 rounded-lg border border-border p-4 md:grid-cols-[1fr_2fr_auto]">
                <Field id={`hl-title-${i}`} label="Título" error={errors.highlights?.[i]?.title?.message}>
                  <Input id={`hl-title-${i}`} {...register(`highlights.${i}.title`)} />
                </Field>
                <Field id={`hl-text-${i}`} label="Texto" error={errors.highlights?.[i]?.text?.message}>
                  <Input id={`hl-text-${i}`} {...register(`highlights.${i}.text`)} />
                </Field>
                <Button type="button" size="icon" variant="ghost" className="self-end" aria-label="Remover diferencial" onClick={() => highlights.remove(i)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            {highlights.fields.length > 0 && highlights.fields.length < LIMITS.highlights && (
              <Button type="button" variant="outline" size="sm" onClick={() => highlights.append({ title: "", text: "" })}>
                <Plus className="h-4 w-4" /> Adicionar diferencial
              </Button>
            )}
          </Card>
        </TabsContent>

        {/* ---------- Serviços ---------- */}
        <TabsContent value="servicos" className="mt-6">
          <ServicesManager shopId={data.shopId} services={data.services} />
        </TabsContent>

        {/* ---------- Equipe ---------- */}
        <TabsContent value="equipe" className="mt-6">
          <Card title="Barbeiros exibidos no site" description={`Até ${LIMITS.team}. A seção Equipe só aparece no site quando houver pelo menos um barbeiro.`}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {team.fields.map((f, i) => (
                <div key={f._key} className="space-y-3 rounded-lg border border-border p-4">
                  <ImageField
                    shopId={data.shopId}
                    kind="team"
                    label="Foto"
                    aspect="aspect-[3/4]"
                    value={watch(`team.${i}.photo`) ?? null}
                    onChange={(p) => setValue(`team.${i}.photo`, p, { shouldDirty: true })}
                  />
                  <Field id={`team-name-${i}`} label="Nome" error={errors.team?.[i]?.name?.message}>
                    <Input id={`team-name-${i}`} {...register(`team.${i}.name`)} />
                  </Field>
                  <Field id={`team-role-${i}`} label="Especialidade" error={errors.team?.[i]?.role?.message}>
                    <Input id={`team-role-${i}`} placeholder="Ex.: Especialista em barba" {...register(`team.${i}.role`)} />
                  </Field>
                  <div className="flex justify-between">
                    <div className="flex gap-1">
                      <Button type="button" size="icon" variant="ghost" aria-label="Mover para a esquerda" disabled={i === 0} onClick={() => team.move(i, i - 1)}><ArrowUp className="h-4 w-4 -rotate-90" /></Button>
                      <Button type="button" size="icon" variant="ghost" aria-label="Mover para a direita" disabled={i === team.fields.length - 1} onClick={() => team.move(i, i + 1)}><ArrowDown className="h-4 w-4 -rotate-90" /></Button>
                    </div>
                    <Button type="button" size="sm" variant="ghost" onClick={() => team.remove(i)}><Trash2 className="h-4 w-4" /> Remover</Button>
                  </div>
                </div>
              ))}
              {team.fields.length < LIMITS.team && (
                <button
                  type="button"
                  onClick={() => team.append({ id: crypto.randomUUID(), name: "", role: "", photo: null })}
                  className="grid min-h-60 place-items-center rounded-lg border border-dashed border-border text-sm text-muted-foreground transition-colors hover:bg-muted"
                >
                  <span className="flex flex-col items-center gap-2"><Plus className="h-5 w-5" /> Adicionar barbeiro</span>
                </button>
              )}
            </div>
          </Card>
        </TabsContent>

        {/* ---------- Galeria ---------- */}
        <TabsContent value="galeria" className="mt-6">
          <Card title="Galeria de fotos" description={`Até ${LIMITS.gallery} fotos de cortes, do ambiente e da equipe. A galeria só aparece no site quando houver fotos.`}>
            <label className={`inline-flex cursor-pointer items-center gap-2 rounded-md border border-input px-4 py-2 text-sm font-medium hover:bg-muted ${galleryBusy || gallery.fields.length >= LIMITS.gallery ? "pointer-events-none opacity-50" : ""}`}>
              {galleryBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
              {galleryBusy ? "Enviando…" : "Adicionar fotos"}
              <input type="file" multiple accept="image/png,image/jpeg,image/webp" className="hidden" onChange={addGalleryPhotos} aria-label="Adicionar fotos à galeria" />
            </label>
            {gallery.fields.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {gallery.fields.map((f, i) => (
                  <GalleryItem
                    key={f._key}
                    path={watch(`gallery.${i}.path`)}
                    captionProps={register(`gallery.${i}.caption`)}
                    captionId={`gallery-caption-${i}`}
                    error={errors.gallery?.[i]?.caption?.message}
                    first={i === 0}
                    last={i === gallery.fields.length - 1}
                    onMove={(d) => gallery.move(i, i + d)}
                    onRemove={() => gallery.remove(i)}
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Nenhuma foto ainda.</p>
            )}
          </Card>
        </TabsContent>

        {/* ---------- Contato ---------- */}
        <TabsContent value="contato" className="mt-6 space-y-6">
          <Card title="Endereço e contato" description="O endereço também gera o mapa de localização no site.">
            <Field id="address" label="Endereço completo" error={errors.address?.message} hint="Ex.: Rua das Flores, 123 — Centro, São Paulo/SP">
              <Input id="address" {...register("address")} />
            </Field>
            <div className="grid gap-4 md:grid-cols-2">
              <Field id="phone" label="Telefone" error={errors.phone?.message}>
                <Input id="phone" inputMode="tel" placeholder="(11) 3333-4444" {...register("phone")} />
              </Field>
              <Field id="whatsapp" label="WhatsApp" error={errors.whatsapp?.message} hint="O botão “Agendar horário” abre uma conversa neste número.">
                <Input id="whatsapp" inputMode="tel" placeholder="(11) 98888-7777" {...register("whatsapp")} />
              </Field>
            </div>
            <Field id="email" label="E-mail" error={errors.email?.message}>
              <Input id="email" type="email" {...register("email")} />
            </Field>
          </Card>
          <Card title="Redes sociais" description="Cole o link completo do perfil (começando com https://). Deixe vazio para ocultar.">
            <div className="grid gap-4 md:grid-cols-2">
              {(["instagram", "facebook", "tiktok", "youtube"] as const).map((n) => (
                <Field key={n} id={`social-${n}`} label={{ instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", youtube: "YouTube" }[n]} error={errors.social?.[n]?.message}>
                  <Input id={`social-${n}`} placeholder={`https://${n}.com/suabarbearia`} {...register(`social.${n}`)} />
                </Field>
              ))}
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      <AlertDialog open={confirmPublish} onOpenChange={(o) => !publish.isPending && setConfirmPublish(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publicar alterações?</AlertDialogTitle>
            <AlertDialogDescription>
              O site público em /{data.slug} será atualizado imediatamente com estas alterações. Dica: use “Pré-visualizar” antes para conferir.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={publish.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={publish.isPending}
              onClick={(e) => {
                e.preventDefault();
                form.handleSubmit((v) => publish.mutate(v), onInvalid)();
              }}
            >
              {publish.isPending ? "Publicando…" : "Publicar agora"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <p className="text-center text-xs text-muted-foreground">
        Precisa voltar? <Link to="/dashboard" className="underline">Ir para o início</Link>
      </p>
    </div>
  );
}

function ColorSample({ primary, secondary, name, logo }: { primary: string; secondary: string; name: string; logo: string | null }) {
  const ok = HEX_RE.test(primary) && HEX_RE.test(secondary);
  const { data: logoUrl } = useLogoUrl(logo);
  if (!ok) return null;
  return (
    <div className="overflow-hidden rounded-lg border border-border" aria-label="Amostra das cores">
      {/* Inline colors: this is a live sample of the owner's chosen brand colors. */}
      <div className="flex items-center justify-between gap-4 p-5" style={{ background: secondary }}>
        <div className="flex items-center gap-3">
          {logoUrl ? <img src={logoUrl} alt="" className="h-9 w-9 rounded-full object-cover" /> : <span className="h-9 w-9 rounded-full" style={{ background: primary }} />}
          <span className="font-display text-lg font-semibold" style={{ color: primary }}>{name || "Sua barbearia"}</span>
        </div>
        <span className="px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ background: primary, color: secondary }}>
          Agendar horário
        </span>
      </div>
    </div>
  );
}

function GalleryItem({
  path, captionProps, captionId, error, first, last, onMove, onRemove,
}: {
  path: string;
  captionProps: ReturnType<ReturnType<typeof useForm<SiteDraftInput, unknown, SiteDraft>>["register"]>;
  captionId: string;
  error?: string | undefined;
  first: boolean;
  last: boolean;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  const { data: url } = useLogoUrl(path);
  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <div className="aspect-square overflow-hidden rounded-md bg-muted">{url && <img src={url} alt="" className="h-full w-full object-cover" />}</div>
      <Label htmlFor={captionId} className="sr-only">Legenda</Label>
      <Input id={captionId} placeholder="Legenda (opcional)" {...captionProps} />
      {error && <p className="text-xs text-destructive">{error}</p>}
      <div className="flex justify-between">
        <div className="flex gap-1">
          <Button type="button" size="icon" variant="ghost" aria-label="Mover para trás" disabled={first} onClick={() => onMove(-1)}><ArrowUp className="h-4 w-4 -rotate-90" /></Button>
          <Button type="button" size="icon" variant="ghost" aria-label="Mover para frente" disabled={last} onClick={() => onMove(1)}><ArrowDown className="h-4 w-4 -rotate-90" /></Button>
        </div>
        <Button type="button" size="icon" variant="ghost" aria-label="Remover foto" onClick={onRemove}><Trash2 className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}
