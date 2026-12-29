import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_CONTENT } from "../schemas";
import { SiteAssistant } from "./site-assistant";

const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  upload: vi.fn(),
  publish: vi.fn(),
  discard: vi.fn(),
  save: vi.fn(),
  update: vi.fn(),
}));
vi.mock("../api", () => ({
  loadSiteChat: mocks.load,
  uploadSiteImage: mocks.upload,
  publishSite: mocks.publish,
  discardDraft: mocks.discard,
  saveDraft: mocks.save,
  createService: vi.fn(),
  updateService: mocks.update,
  deleteService: vi.fn(),
  sitePreviewQuery: (id: string) => ({
    queryKey: ["site-preview", id],
    queryFn: async () => ({ hasDraft: true, site: { gallery: [] } }),
  }),
}));

const draft = {
  ...EMPTY_CONTENT,
  name: "Teste",
  address: "",
  phone: "",
  whatsapp: "",
  email: "",
  primary_color: "#c8a24a",
  secondary_color: "#1a1a1a",
  logo_url: null,
};
const service = {
  id: "s",
  name: "Corte",
  description: null,
  price_cents: 4000,
  duration_min: null,
  active: true,
};
function open() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SiteAssistant shopId="loja" />
    </QueryClientProvider>,
  );
}
function say(text: string) {
  fireEvent.change(screen.getByLabelText("Mensagem para o assistente"), {
    target: { value: text },
  });
  fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
}
async function attach() {
  fireEvent.change(screen.getByLabelText("Escolher fotos"), {
    target: { files: [new File(["x"], "corte.jpg", { type: "image/jpeg" })] },
  });
  await screen.findByAltText("Foto anexada");
  await waitFor(() => expect(screen.queryByText("Enviando foto…")).not.toBeInTheDocument());
}

beforeEach(() => {
  Object.values(mocks).forEach((m) => m.mockReset().mockResolvedValue(undefined));
  mocks.load.mockResolvedValue({ draft, hasDraft: false, services: [service] });
  mocks.upload.mockResolvedValue("loja/site/chat-1.webp");
  URL.createObjectURL = () => "blob:foto";
  URL.revokeObjectURL = () => {};
});

describe("chat do site", () => {
  it("coloca a foto no rascunho e só publica quando o dono clica", async () => {
    open();
    await attach();
    say("Coloca essa foto na galeria");
    expect(await screen.findByText("Galeria: foto 1 adicionada")).toBeInTheDocument();
    expect(mocks.save.mock.calls[0]?.[1].gallery).toMatchObject([
      { path: "loja/site/chat-1.webp" },
    ]);
    expect(mocks.publish).not.toHaveBeenCalled();
    const publish = screen.getByRole("button", { name: "Publicar" });
    await waitFor(() => expect(publish).toBeEnabled());
    fireEvent.click(publish);
    await waitFor(() => expect(mocks.publish).toHaveBeenCalledWith("loja"));
  });
  it("pergunta com botões e lembra da foto", async () => {
    open();
    await attach();
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    const banner = await screen.findByRole("button", { name: "Banner" });
    expect(mocks.save).not.toHaveBeenCalled();
    await waitFor(() => expect(banner).toBeEnabled());
    fireEvent.click(banner);
    expect(await screen.findByText("Foto do banner: trocada")).toBeInTheDocument();
    expect(mocks.save.mock.calls[0]?.[1].hero_image).toBe("loja/site/chat-1.webp");
  });
  it("não deixa publicar com foto ainda não enviada, pois a limpeza a apagaria", async () => {
    open();
    const publish = await screen.findByRole("button", { name: "Publicar no site" });
    expect(publish).toBeEnabled();
    await attach();
    expect(publish).toBeDisabled();
  });
  it("desfaz a última alteração", async () => {
    open();
    say("Muda a cor para azul");
    const undo = await screen.findByRole("button", { name: "Desfazer" });
    await waitFor(() => expect(undo).toBeEnabled());
    fireEvent.click(undo);
    expect(await screen.findByText("Alteração desfeita")).toBeInTheDocument();
    expect(mocks.discard).toHaveBeenCalledWith("loja");
  });
  it("só muda o preço depois de confirmar", async () => {
    open();
    say("Corte agora é 45");
    const confirm = await screen.findByRole("button", { name: "Confirmar" });
    expect(mocks.update).not.toHaveBeenCalled();
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    expect(await screen.findByText("Confirmado")).toBeInTheDocument();
    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.update).toHaveBeenCalledWith("s", { price_cents: 4500 });
  });
  it("erro em um botão rápido não apaga a foto já anexada", async () => {
    mocks.load.mockRejectedValue(new Error("Sem conexão."));
    open();
    await attach();
    fireEvent.click(screen.getByRole("button", { name: "Mudar cores" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Sem conexão.");
    expect(screen.getByAltText("Foto anexada")).toBeInTheDocument();
  });
  it("se não conseguir salvar, avisa e devolve a mensagem", async () => {
    mocks.save.mockRejectedValue(new Error("Sem permissão."));
    open();
    say("Muda a cor para azul");
    expect(await screen.findByRole("alert")).toHaveTextContent("Sem permissão.");
    expect(screen.getByLabelText("Mensagem para o assistente")).toHaveValue("Muda a cor para azul");
    expect(screen.queryByRole("button", { name: "Desfazer" })).not.toBeInTheDocument();
  });
});
