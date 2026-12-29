import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  Eye,
  ImagePlus,
  Loader2,
  MessageCircle,
  Rocket,
  Send,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  createService,
  deleteService,
  discardDraft,
  loadSiteChat,
  publishSite,
  saveDraft,
  sitePreviewQuery,
  updateService,
  uploadSiteImage,
} from "../api";
import type { SiteDraft } from "../schemas";
import { applyOperations, contrastRatio, type ServiceAction } from "../site-chat";
import { interpret, MENU, type Pending } from "../site-chat-parser";

const MAX_PHOTOS = 8;

interface Photo {
  path: string;
  url: string;
}
interface ServiceCard {
  action: ServiceAction;
  status: "pending" | "done" | "cancelled";
}
interface Message {
  id: string;
  role: "user" | "assistant";
  text: string;
  photos?: Photo[];
  applied?: string[];
  rejected?: string[];
  services?: ServiceCard[];
  choices?: string[];
  /** Gallery ids in the order the numbers refer to. */
  gallery?: string[];
  undo?: { previous: SiteDraft | null };
  undone?: boolean;
  failed?: boolean;
}

export function SiteAssistant({ shopId }: { shopId: string }) {
  const qc = useQueryClient();
  const { data: preview } = useQuery(sitePreviewQuery(shopId));
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [attached, setAttached] = useState<Photo[]>([]);
  const [uploading, setUploading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [version, setVersion] = useState(0);
  /** What the next message may refer to: an open question and the last photos sent. */
  const context = useRef<{ pending: Pending | null; lastPhotos: string[] }>({
    pending: null,
    lastPhotos: [],
  });
  const fileInput = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const objectUrls = useRef<string[]>([]);

  useEffect(() => {
    const urls = objectUrls.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const patch = (id: string, change: (m: Message) => Message) =>
    setMessages((list) => list.map((m) => (m.id === id ? change(m) : m)));

  async function refresh() {
    // Drop (not just invalidate) the editor copy: its form must never start from an older draft.
    qc.removeQueries({ queryKey: ["site-editor", shopId] });
    setVersion((v) => v + 1);
    await qc.invalidateQueries({ queryKey: ["site-preview", shopId] });
  }

  const send = useMutation({
    mutationFn: async (input: { message: string; photos: Photo[] }) => {
      const photos = input.photos.map((p) => p.path);
      const site = await loadSiteChat(shopId);
      const turn = interpret(input.message, {
        draft: site.draft,
        services: site.services,
        photos,
        lastPhotos: context.current.lastPhotos,
        pending: context.current.pending,
      });
      const result = applyOperations(site.draft, turn.operations);
      if (result.applied.length) await saveDraft(shopId, result.draft);
      const { primary_color, secondary_color } = result.draft;
      if (
        turn.operations.some((o) => o.op === "set_colors") &&
        contrastRatio(primary_color, secondary_color) < 3
      )
        result.rejected.push(
          "Atenção: as duas cores ficaram parecidas e alguns textos podem ficar difíceis de ler.",
        );
      return { site, turn, result, photos };
    },
    onSuccess: async ({ site, turn, result, photos }) => {
      context.current = {
        pending: turn.pending,
        lastPhotos: photos.length ? photos : context.current.lastPhotos,
      };
      const changed = result.applied.length > 0;
      const failed = turn.operations.length > 0 && !changed;
      const intro = changed
        ? "Pronto! Confira a prévia antes de publicar."
        : failed
          ? "Não consegui fazer essa mudança."
          : turn.services.length
            ? "Confira e confirme:"
            : "";
      setMessages((l) => [
        // Only the latest change can be undone: older snapshots would erase newer changes.
        ...l.map((m) => {
          if (!changed || !m.undo) return m;
          const { undo: _old, ...rest } = m;
          return rest;
        }),
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: [intro, failed ? "" : turn.reply].filter(Boolean).join(" "),
          applied: result.applied,
          rejected: result.rejected,
          services: turn.services.map((action) => ({ action, status: "pending" as const })),
          choices: turn.choices,
          ...(turn.showGallery ? { gallery: site.draft.gallery.map((g) => g.id) } : {}),
          ...(changed ? { undo: { previous: site.hasDraft ? site.draft : null } } : {}),
        },
      ]);
      if (changed) await refresh();
    },
    onError: (e: Error, input) => {
      // Give the message back so the owner can simply send it again.
      // A quick reply leaves the composer as it was, so never overwrite what is there.
      if (input.photos.length) setAttached(input.photos);
      setText((current) => current || input.message);
      setMessages((l) => [
        ...l,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: e.message || "Não consegui salvar agora. Tente de novo.",
          failed: true,
        },
      ]);
    },
  });

  const publish = useMutation({
    mutationFn: () => publishSite(shopId),
    onSuccess: async () => {
      setMessages((l) => l.map(({ undo: _undo, ...m }) => m));
      // Publishing deletes photos that are not used in the site, so stop referring to them.
      context.current = { pending: null, lastPhotos: [] };
      await refresh();
      await qc.invalidateQueries({ queryKey: ["access"] });
      toast.success("Site publicado! As alterações já estão no ar.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const undo = useMutation({
    mutationFn: async (m: Message) => {
      if (!m.undo) return;
      if (m.undo.previous) await saveDraft(shopId, m.undo.previous);
      else await discardDraft(shopId);
    },
    onSuccess: async (_data, m) => {
      patch(m.id, ({ undo: _undo, ...rest }) => ({ ...rest, undone: true }));
      await refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const setService = (id: string, index: number, status: ServiceCard["status"]) =>
    patch(id, (m) => ({
      ...m,
      services: (m.services ?? []).map((s, i) => (i === index ? { ...s, status } : s)),
    }));
  const service = useMutation({
    mutationFn: async ({ action }: { id: string; index: number; action: ServiceAction }) => {
      if (action.kind === "create") await createService(shopId, action.values);
      else if (action.kind === "update") await updateService(action.id, action.values);
      else await deleteService(action.id);
    },
    onSuccess: async (_data, v) => {
      setService(v.id, v.index, "done");
      await refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const working = send.isPending || publish.isPending || undo.isPending || service.isPending;
  // Publishing also cleans unused files, which would include photos still waiting to be sent.
  const canPublish = !working && !uploading && !attached.length;
  const hasDraft = !!preview?.hasDraft;
  const gallery = new Map(preview?.site.gallery.map((g) => [g.id, g]));

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [messages, send.isPending]);

  async function addFiles(files: File[]) {
    if (!files.length || uploading) return;
    const room = MAX_PHOTOS - attached.length;
    if (files.length > room) toast.warning(`Envie até ${MAX_PHOTOS} fotos por mensagem.`);
    setUploading(true);
    try {
      for (const file of files.slice(0, Math.max(room, 0))) {
        const path = await uploadSiteImage(shopId, file, "chat");
        const url = URL.createObjectURL(file);
        objectUrls.current.push(url);
        setAttached((l) => [...l, { path, url }]);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao enviar a foto.");
    } finally {
      setUploading(false);
    }
  }

  function submit(quickReply?: string) {
    if (working || uploading) return;
    const photos = quickReply ? [] : attached;
    const message = quickReply ?? (text.trim() || (photos.length ? "Enviei esta foto." : ""));
    if (!message) return;
    setMessages((l) => [...l, { id: crypto.randomUUID(), role: "user", text: message, photos }]);
    if (!quickReply) {
      setText("");
      setAttached([]);
    }
    send.mutate({ message, photos });
  }

  const choiceButtons = (choices: string[], className = "") => (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {choices.map((choice, i) => (
        <button
          key={i}
          type="button"
          disabled={working || uploading}
          onClick={() => submit(choice)}
          className="min-h-9 rounded-full border border-border bg-background px-3 py-1.5 text-xs text-foreground transition-colors hover:bg-muted disabled:opacity-50"
        >
          {choice}
        </button>
      ))}
    </div>
  );

  const frame = (
    <iframe
      key={version}
      title="Prévia do site"
      src={`/painel/${shopId}/previa?embed=true`}
      className="h-full w-full bg-background"
    />
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-2xl font-semibold md:text-3xl">
            <MessageCircle className="h-5 w-5 shrink-0 text-accent" /> Assistente do Site
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Envie uma foto ou escreva o que quer mudar. O site só muda quando você publicar.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="lg:hidden" onClick={() => setPreviewOpen(true)}>
            <Eye className="h-4 w-4" /> Ver prévia
          </Button>
          <Button disabled={!hasDraft || !canPublish} onClick={() => publish.mutate()}>
            {publish.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Rocket className="h-4 w-4" />
            )}
            {publish.isPending ? "Publicando…" : hasDraft ? "Publicar no site" : "Tudo publicado"}
          </Button>
        </div>
      </div>

      <div className="grid gap-5 lg:h-[calc(100dvh-11rem)] lg:grid-cols-2">
        <section
          aria-label="Conversa com o assistente"
          className="flex h-[calc(100dvh-15rem)] min-h-96 min-w-0 flex-col rounded-xl border border-border bg-card shadow-soft lg:h-full"
        >
          <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
            {messages.length === 0 && (
              <div className="space-y-4 py-6 text-center">
                <p className="font-medium">O que vamos mudar no seu site?</p>
                <p className="mx-auto max-w-sm text-sm text-muted-foreground">
                  Anexe uma foto e escreva, por exemplo, “coloca essa foto na galeria de cortes”. Ou
                  comece por aqui:
                </p>
                {choiceButtons(MENU, "justify-center")}
              </div>
            )}

            {messages.map((m, index) => {
              const last = index === messages.length - 1;
              return (
                <div
                  key={m.id}
                  className={
                    m.role === "user"
                      ? "ml-auto w-fit max-w-[85%] space-y-2 rounded-xl bg-primary px-4 py-3 text-primary-foreground"
                      : "w-fit max-w-[92%] space-y-3 rounded-xl bg-muted px-4 py-3"
                  }
                >
                  {!!m.photos?.length && (
                    <div className="flex flex-wrap gap-2">
                      {m.photos.map((p) => (
                        <img
                          key={p.path}
                          src={p.url}
                          alt="Foto enviada"
                          className="h-24 w-24 rounded-md object-cover"
                        />
                      ))}
                    </div>
                  )}
                  <p
                    role={m.failed ? "alert" : undefined}
                    className="whitespace-pre-wrap break-words text-sm leading-relaxed"
                  >
                    {m.text}
                  </p>

                  {!!m.applied?.length && (
                    <ul
                      className={`space-y-1 text-sm ${m.undone ? "text-muted-foreground line-through" : ""}`}
                    >
                      {m.applied.map((a, i) => (
                        <li key={i} className="flex gap-2">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                          <span className="min-w-0 break-words">{a}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {m.rejected?.map((r) => (
                    <p key={r} className="flex gap-2 text-sm text-destructive">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {r}
                    </p>
                  ))}

                  {last && !!m.gallery?.length && (
                    <ol className="grid grid-cols-4 gap-2">
                      {m.gallery.map((id, i) => (
                        <li key={id} className="relative aspect-square rounded-md bg-card">
                          <img
                            src={gallery.get(id)?.url}
                            alt={gallery.get(id)?.caption || `Foto ${i + 1}`}
                            className="h-full w-full rounded-md object-cover"
                          />
                          <span className="absolute left-1 top-1 rounded bg-background/90 px-1.5 text-xs font-semibold">
                            {i + 1}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                  {last && !!m.choices?.length && choiceButtons(m.choices)}

                  {m.services?.map((s, i) => (
                    <div key={i} className="space-y-2 rounded-lg border border-border bg-card p-3">
                      <p className="text-sm font-medium">{s.action.summary}</p>
                      {s.status === "pending" ? (
                        <>
                          <p className="text-xs text-muted-foreground">
                            Serviços mudam na hora, no site e na agenda.
                          </p>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant={s.action.kind === "remove" ? "destructive" : "default"}
                              disabled={working}
                              onClick={() =>
                                service.mutate({ id: m.id, index: i, action: s.action })
                              }
                            >
                              Confirmar
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={working}
                              onClick={() => setService(m.id, i, "cancelled")}
                            >
                              Cancelar
                            </Button>
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          {s.status === "done" ? "Confirmado" : "Cancelado"}
                        </p>
                      )}
                    </div>
                  ))}

                  {m.undone && <p className="text-xs text-muted-foreground">Alteração desfeita</p>}
                  {m.undo && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="lg:hidden"
                        onClick={() => setPreviewOpen(true)}
                      >
                        <Eye className="h-4 w-4" /> Ver como ficou
                      </Button>
                      <Button size="sm" disabled={!canPublish} onClick={() => publish.mutate()}>
                        <Rocket className="h-4 w-4" /> Publicar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={working}
                        onClick={() => undo.mutate(m)}
                      >
                        <Undo2 className="h-4 w-4" /> Desfazer
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
            {send.isPending && (
              <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Preparando a alteração…
              </p>
            )}
            <div ref={end} />
          </div>

          <form
            className="space-y-3 border-t border-border p-3"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            {(attached.length > 0 || uploading) && (
              <div className="flex flex-wrap items-center gap-2">
                {attached.map((p) => (
                  <div key={p.path} className="relative">
                    <img
                      src={p.url}
                      alt="Foto anexada"
                      className="h-16 w-16 rounded-md object-cover"
                    />
                    <button
                      type="button"
                      aria-label="Remover foto anexada"
                      onClick={() => setAttached((l) => l.filter((x) => x.path !== p.path))}
                      className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full border border-border bg-background"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {uploading && (
                  <span role="status" className="flex items-center gap-2 text-xs">
                    <Loader2 className="h-4 w-4 animate-spin" /> Enviando foto…
                  </span>
                )}
              </div>
            )}
            <div className="flex items-end gap-2">
              <Button
                type="button"
                size="icon"
                variant="outline"
                aria-label="Anexar foto"
                disabled={uploading || working}
                onClick={() => fileInput.current?.click()}
              >
                <ImagePlus className="h-4 w-4" />
              </Button>
              <input
                ref={fileInput}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                aria-label="Escolher fotos"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  void addFiles(files);
                }}
              />
              <Textarea
                rows={2}
                value={text}
                maxLength={2000}
                aria-label="Mensagem para o assistente"
                placeholder="Ex.: coloca essa foto na galeria de cortes"
                className="min-h-11 flex-1 resize-none"
                onChange={(e) => setText(e.target.value)}
                onPaste={(e) => {
                  const files = Array.from(e.clipboardData.files);
                  if (!files.length || working) return;
                  e.preventDefault();
                  void addFiles(files);
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  submit();
                }}
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Enviar"
                disabled={working || uploading || (!text.trim() && !attached.length)}
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Use só fotos que você tem autorização para publicar.
            </p>
          </form>
        </section>

        <section
          aria-label="Prévia"
          className="hidden overflow-hidden rounded-xl border border-border shadow-soft lg:block"
        >
          {frame}
        </section>
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="flex h-[92dvh] w-[96vw] max-w-3xl flex-col gap-3 p-3">
          <DialogTitle className="text-base">Prévia do site</DialogTitle>
          <DialogDescription className="sr-only">
            Como o site ficará depois de publicar.
          </DialogDescription>
          <div className="min-h-0 flex-1 overflow-hidden rounded-md">{frame}</div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
