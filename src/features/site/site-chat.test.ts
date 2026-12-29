import { describe, expect, it } from "vitest";
import { EMPTY_CONTENT, LIMITS, type SiteDraft } from "./schemas";
import { applyOperations, contrastRatio, type ChatService } from "./site-chat";
import { interpret, MENU, plain, type ChatContext, type ChatTurn } from "./site-chat-parser";

const draft: SiteDraft = {
  ...EMPTY_CONTENT,
  name: "Barbearia Teste",
  address: "",
  phone: "",
  whatsapp: "",
  email: "",
  primary_color: "#c8a24a",
  secondary_color: "#1a1a1a",
  logo_url: null,
  highlights: [{ title: "Wi-Fi", text: "" }],
  team: [
    { id: "t1", name: "João Silva", role: "Barba", photo: "velha" },
    { id: "t2", name: "Pedro", role: "", photo: null },
  ],
  gallery: ["a", "b", "c"].map((id) => ({ id, path: `p-${id}`, caption: id })),
};
const service = (id: string, name: string): ChatService => ({
  id,
  name,
  description: null,
  price_cents: 4000,
  duration_min: 30,
  active: true,
});
const services = [
  service("s1", "Corte masculino"),
  service("s2", "Barba"),
  service("s3", "Combo 2 em 1"),
];
const ctx = (extra: Partial<ChatContext> = {}): ChatContext => ({
  draft,
  services,
  photos: [],
  lastPhotos: [],
  pending: null,
  ...extra,
});
const say = (text: string, extra: Partial<ChatContext> = {}) => interpret(text, ctx(extra));
const ops = (text: string, extra: Partial<ChatContext> = {}) => say(text, extra).operations;
const reply = (before: ChatTurn, text: string, extra: Partial<ChatContext> = {}) =>
  say(text, { pending: before.pending, ...extra });
const F = { photos: ["nova"] };

describe("chat do site: fotos", () => {
  it.each([
    [
      "eu quero colocar essa foto na galeria de cortes",
      { op: "gallery_add", photo: "nova", caption: "" },
    ],
    [
      "coloca na galeria com a legenda: Degradê do João",
      { op: "gallery_add", photo: "nova", caption: "Degradê do João" },
    ],
    ["adiciona esse corte", { op: "gallery_add", photo: "nova", caption: "" }],
    ["troca a foto 2 da galeria por essa", { op: "gallery_update", id: "b", photo: "nova" }],
    ["muda a logo", { op: "set_image", target: "logo", photo: "nova" }],
    ["quero essa imagem no fundo do site", { op: "set_image", target: "banner", photo: "nova" }],
    ["usa na seção sobre", { op: "set_image", target: "about", photo: "nova" }],
    ["troca a foto do joao", { op: "team_update", id: "t1", photo: "nova" }],
    [
      "novo barbeiro chamado Lucas Lima",
      { op: "team_add", name: "Lucas Lima", role: "", photo: "nova" },
    ],
  ])("%s", (text, expected) => {
    expect(ops(text, F)).toEqual([expected]);
  });
  it.each([
    ["bota essa na galeria com a legenda degradê navalhado", "degradê navalhado"],
    ["coloca com a legenda Corte do João na galeria", "Corte do João"],
    ["põe na galeria com legenda", ""],
  ])("legenda sem dois-pontos: %s", (text, caption) => {
    expect(ops(text, F)).toEqual([{ op: "gallery_add", photo: "nova", caption }]);
  });
  it("adiciona várias fotos de uma vez, mas não em lugar de foto única", () => {
    const photos = ["x", "y"];
    expect(ops("põe na galeria", { photos })).toHaveLength(2);
    expect(ops("troca o banner", { photos })).toEqual([]);
  });
  it("pergunta onde usar e aproveita a resposta", () => {
    const asked = say("Enviei esta foto.", F);
    expect(asked.operations).toEqual([]);
    expect(asked.choices).toContain("Galeria");
    expect(reply(asked, "Banner").operations).toEqual([
      { op: "set_image", target: "banner", photo: "nova" },
    ]);
    const who = reply(asked, "Foto de barbeiro");
    expect(who.choices).toEqual(["João Silva", "Pedro", "Novo barbeiro"]);
    expect(reply(who, "Pedro").operations).toEqual([
      { op: "team_update", id: "t2", photo: "nova" },
    ]);
    expect(reply(reply(who, "Novo barbeiro"), "Rafael").operations).toMatchObject([
      { op: "team_add", name: "Rafael", photo: "nova" },
    ]);
  });
  it("pede a foto quando falta e usa a próxima enviada", () => {
    const asked = say("Trocar banner");
    expect(asked.operations).toEqual([]);
    expect(reply(asked, "Enviei esta foto.", F).operations).toEqual([
      { op: "set_image", target: "banner", photo: "nova" },
    ]);
  });
  it("reaproveita a última foto enviada", () => {
    expect(ops("usa essa mesma foto no banner", { lastPhotos: ["velha"] })).toEqual([
      { op: "set_image", target: "banner", photo: "velha" },
    ]);
  });
});

describe("chat do site: pedidos que não devem mudar nada", () => {
  it.each([
    "não quero remover o João",
    "não apaga a foto 2",
    "Não muda o preço da barba para 50",
    "não precisa trocar a logo",
  ])("%s", (text) => {
    const t = say(text);
    expect(t.operations).toEqual([]);
    expect(t.services).toEqual([]);
    expect(t.pending).toBeNull();
  });
  it("uma recusa com foto pergunta onde usar", () => {
    const t = say("não quero na logo", F);
    expect(t.operations).toEqual([]);
    expect(t.pending).toEqual({ kind: "place_photo", photos: ["nova"] });
  });
  it("um pedido novo não vira nome de barbeiro, slogan nem legenda", () => {
    expect(ops("quero mudar a logo", { pending: { kind: "new_barber", photo: null } })).toEqual([]);
    expect(ops("Trocar banner", { pending: { kind: "value", field: "tagline" } })).toEqual([]);
    expect(ops("Mudar cores", { pending: { kind: "caption", id: "a" } })).toEqual([]);
  });
  it("um slogan que começa com verbo ou com não continua valendo", () => {
    const pending = { kind: "value", field: "tagline" } as const;
    for (const value of ["Mude seu visual", "Não mude de barbeiro"])
      expect(ops(value, { pending })).toEqual([{ op: "set_text", field: "tagline", value }]);
  });
});

describe("chat do site: galeria e equipe", () => {
  it.each([
    ["remove a foto 2 da galeria", [{ op: "gallery_remove", id: "b" }]],
    [
      "apaga a primeira e a última foto",
      [
        { op: "gallery_remove", id: "a" },
        { op: "gallery_remove", id: "c" },
      ],
    ],
    ["move a foto 3 para 1", [{ op: "gallery_update", id: "c", position: 1 }]],
    [
      "muda a legenda da foto 2 para Corte 3 na lateral",
      [{ op: "gallery_update", id: "b", caption: "Corte 3 na lateral" }],
    ],
    [
      "legenda da última foto: Navalhado",
      [{ op: "gallery_update", id: "c", caption: "Navalhado" }],
    ],
    ["remove a foto do João", [{ op: "team_update", id: "t1", photo: null }]],
    ["remove o barbeiro Pedro", [{ op: "team_remove", id: "t2" }]],
    [
      "muda o nome do Pedro para Pedro Souza",
      [{ op: "team_update", id: "t2", name: "Pedro Souza" }],
    ],
    ["a especialidade do Pedro é Degradê", [{ op: "team_update", id: "t2", role: "Degradê" }]],
    ["adiciona o barbeiro Lucas", [{ op: "team_add", name: "Lucas", role: "", photo: null }]],
    ["remove o banner", [{ op: "set_image", target: "banner", photo: null }]],
  ])("%s", (text, expected) => {
    expect(ops(text)).toEqual(expected);
  });
  it("mostra a galeria numerada quando falta dizer qual foto", () => {
    const asked = say("remove uma foto da galeria");
    expect(asked).toMatchObject({ operations: [], showGallery: true });
    expect(reply(asked, "3").operations).toEqual([{ op: "gallery_remove", id: "c" }]);
    const caption = say("Mudar legenda");
    const which = reply(caption, "2");
    expect(reply(which, "Social: clássico").operations).toEqual([
      { op: "gallery_update", id: "b", caption: "Social: clássico" },
    ]);
  });
  it("não remove nada quando o número não existe", () => {
    expect(ops("remove a foto 9 da galeria")).toEqual([]);
    expect(ops("remove as fotos 1 e 9 da galeria")).toEqual([]);
  });
});

describe("chat do site: cores e textos", () => {
  it.each([
    ["muda a cor do site para azul", { primary: "#2f6fd6" }],
    ["quero o site em preto e dourado", { primary: "#c8a24a", secondary: "#121212" }],
    ["fundo azul marinho", { secondary: "#14213d" }],
    ["muda a cor: fundo branco e botões pretos", { primary: "#121212", secondary: "#ffffff" }],
    ["botões brancos e fundo vinho no site", { primary: "#ffffff", secondary: "#6b1a2a" }],
    ["cor #AABBCC", { primary: "#aabbcc" }],
    ["cores verde inglês", { primary: "#c8a24a", secondary: "#1d2a22" }],
  ])("%s", (text, expected) => {
    expect(ops(text)).toEqual([{ op: "set_colors", ...expected }]);
  });
  it("oferece paletas quando a cor não foi dita", () => {
    const asked = say("Mudar cores");
    expect(asked.choices).toContain("Cobre");
    expect(reply(asked, "Bordô").operations).toMatchObject([{ secondary: "#2b1418" }]);
  });
  it.each([
    ["muda o slogan para Estilo de verdade", "tagline", "Estilo de verdade"],
    ["muda o nome da barbearia para Barbearia do Zé", "name", "Barbearia do Zé"],
    [
      'texto sobre a barbearia: "Desde o começo, para você."',
      "about_text",
      "Desde o começo, para você.",
    ],
    ["meu endereço é Rua das Rosas, 123 - Centro", "address", "Rua das Rosas, 123 - Centro"],
    ["meu whatsapp agora é (11) 98888-7777", "whatsapp", "(11) 98888-7777"],
    ["o email é contato@teste.com", "email", "contato@teste.com"],
    ["instagram @barbearia.teste", "instagram", "https://instagram.com/barbearia.teste"],
    ["facebook https://facebook.com/teste", "facebook", "https://facebook.com/teste"],
    ["remove o tiktok", "tiktok", ""],
  ])("%s", (text, field, value) => {
    expect(ops(text)).toEqual([{ op: "set_text", field, value }]);
  });
  it("pede o texto e usa a mensagem seguinte inteira, sem interpretar como comando", () => {
    const asked = say("Mudar slogan");
    expect(reply(asked, "Remove o estresse e muda seu visual").operations).toEqual([
      { op: "set_text", field: "tagline", value: "Remove o estresse e muda seu visual" },
    ]);
    expect(reply(asked, "Cancelar")).toMatchObject({ operations: [], pending: null });
  });
  it("adiciona e remove diferenciais", () => {
    const asked = say("adiciona um diferencial");
    const added = reply(asked, "Café grátis - Sempre quente");
    expect(added.operations).toMatchObject([
      { items: [{ title: "Wi-Fi" }, { title: "Café grátis", text: "Sempre quente" }] },
    ]);
    expect(ops("remove o diferencial Wi-Fi")).toMatchObject([{ items: [] }]);
  });
});

describe("chat do site: serviços sempre pedem confirmação", () => {
  it.each([
    ["corte agora é 45", "s1", { price_cents: 4500 }],
    ["muda o preço da barba de 40 para R$ 35,50", "s2", { price_cents: 3550 }],
    ["combo 2 em 1 custa 70 reais", "s3", { price_cents: 7000 }],
    ["o serviço barba dura 20 min", "s2", { duration_min: 20 }],
    ["esconde o serviço barba", "s2", { active: false }],
  ])("%s", (text, id, values) => {
    const t = say(text);
    expect(t.operations).toEqual([]);
    expect(t.services).toMatchObject([{ kind: "update", id, values }]);
  });
  it("cria e exclui", () => {
    expect(say("adiciona o serviço Sobrancelha por 20 reais").services).toMatchObject([
      { kind: "create", values: { name: "Sobrancelha", price_cents: 2000 } },
    ]);
    expect(say("exclui o serviço barba").services).toMatchObject([{ kind: "remove", id: "s2" }]);
  });
  it("pergunta qual serviço e qual preço", () => {
    const which = say("Mudar preço");
    expect(which.choices).toContain("Barba");
    const price = reply(which, "Barba");
    expect(price.services).toEqual([]);
    expect(reply(price, "50").services).toMatchObject([{ values: { price_cents: 5000 } }]);
    expect(reply(say("novo serviço"), "Pigmentação 1.200,00").services).toMatchObject([
      { values: { name: "Pigmentação", price_cents: 120000 } },
    ]);
  });
});

describe("chat do site: dúvidas", () => {
  it("não altera nada quando não entende ou é de outro menu", () => {
    for (const text of ["bom dia", "abacaxi", "muda meu horário de sábado", "publicar"]) {
      const t = say(text);
      expect(t.operations).toEqual([]);
      expect(t.services).toEqual([]);
      expect(t.reply).not.toBe("");
    }
    expect(say("abacaxi").choices).toEqual(MENU);
  });
  it("todo botão do menu leva a algum lugar", () => {
    for (const item of MENU) expect(say(item).reply).not.toContain("Não entendi");
  });
  it("normaliza sem mudar o tamanho do texto", () => {
    expect(plain("Ação É 😀")).toBe("acao e 😀");
  });
});

describe("aplicação das mudanças", () => {
  const run = (o: Parameters<typeof applyOperations>[1], base = draft) =>
    applyOperations(base, o, () => "novo");
  it("aplica sem alterar o original e mantém o alvo certo ao remover várias", () => {
    const r = run([
      { op: "gallery_remove", id: "a" },
      { op: "gallery_remove", id: "b" },
      { op: "gallery_add", photo: "nova", caption: "" },
    ]);
    expect(r.draft.gallery.map((g) => g.id)).toEqual(["c", "novo"]);
    expect(draft.gallery).toHaveLength(3);
  });
  it("recusa só a operação inválida", () => {
    const r = run([
      { op: "set_text", field: "instagram", value: "javascript:alert(1)" },
      { op: "gallery_remove", id: "sumiu" },
      { op: "set_text", field: "name", value: "" },
      { op: "set_text", field: "whatsapp", value: "(11) 98888-7777" },
    ]);
    expect(r.rejected).toHaveLength(3);
    expect(r.draft).toEqual({ ...draft, whatsapp: "11988887777" });
  });
  it("respeita o limite da galeria e não culpa problemas antigos", () => {
    const full = {
      ...draft,
      social: { ...draft.social, facebook: "sem-link" },
      gallery: Array.from({ length: LIMITS.gallery }, (_, i) => ({
        id: `${i}`,
        path: "p",
        caption: "",
      })),
    };
    const r = run(
      [
        { op: "gallery_add", photo: "nova", caption: "" },
        { op: "set_text", field: "tagline", value: "Ok" },
      ],
      full,
    );
    expect(r.rejected[0]).toContain(String(LIMITS.gallery));
    expect(r.applied).toHaveLength(1);
  });
  it("mede o contraste entre as cores", () => {
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21);
  });
});
