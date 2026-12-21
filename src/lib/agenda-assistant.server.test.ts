import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import { analyzeAgenda } from "./agenda-assistant.server";

const { inference } = vi.hoisted(() => ({ inference: vi.fn() }));
vi.mock("@lovable.dev/ai-gateway", async (importOriginal) => {
  const original = await importOriginal<typeof import("@lovable.dev/ai-gateway")>();
  return { ...original, streamResponse: inference };
});

const input = { shopId: "81753a48-c2c1-4b9a-896f-ad4207a6aafc", challenge: "Como aproveitar os horários livres?", from: "2026-12-21", to: "2026-12-21" };
function testClient(allowed: boolean, oversized = false) {
  const calls: { path: string; query: string; body: string }[] = [];
  const client = createClient<Database>("https://example.invalid", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (request, init) => {
      const url = new URL(typeof request === "string" ? request : request instanceof URL ? request.href : request.url);
      calls.push({ path: url.pathname, query: url.search, body: typeof init?.body === "string" ? init.body : "" });
      let body: unknown = [];
      if (url.pathname.endsWith("has_shop_role")) body = allowed;
      if (url.pathname.endsWith("shop_timezone")) body = "America/Sao_Paulo";
      if (url.pathname.endsWith("shop_professionals")) body = [{ id: "p-id", name: "Profissional privado", active: true, slot_minutes: 30, accepts_bookings: true }];
      const offset = Number(url.searchParams.get("offset") ?? "0");
      if (url.pathname.endsWith("appointments") && (offset === 0 || oversized)) body = Array.from({ length: oversized ? 200 : 1 }, () => ({ barber_id: "p-id", starts_at: "2026-12-21T14:00:00Z", ends_at: "2026-12-21T14:30:00Z", status: "confirmed" }));
      if (url.pathname.endsWith("staff_free_slots") && offset === 0) body = [{ slot_start: "2026-12-21T15:00:00Z", slot_end: "2026-12-21T15:30:00Z" }];
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    } },
  });
  return { client, calls };
}

beforeEach(() => {
  inference.mockReset();
  inference.mockImplementation(async () => (async function* () {
    yield { type: "response.output_text.delta", delta: "P1 possui uma vaga às 12:00. Nada foi alterado." };
    yield { type: "response.completed" };
  })());
});

describe("análise de agenda no servidor", () => {
  it("nega barbeiro e dono de outra loja antes de ler dados ou chamar IA", async () => {
    const { client, calls } = testClient(false);
    await expect(analyzeAgenda(client, "caller-id", input)).rejects.toThrow("Somente o dono");
    expect(calls).toHaveLength(1);
    expect(JSON.parse(calls[0]?.body ?? "{}")).toEqual({ _uid: "caller-id", _shop: input.shopId, _role: "owner" });
    expect(inference).not.toHaveBeenCalled();
  });
  it("consulta a loja correta e pagina até esgotar, usando horários do motor existente", async () => {
    const { client, calls } = testClient(true);
    const result = await analyzeAgenda(client, "caller-id", input);
    expect(result.ok).toBe(true);
    const appointmentCalls = calls.filter((call) => call.path.endsWith("appointments"));
    expect(appointmentCalls).toHaveLength(2);
    expect(new URLSearchParams(appointmentCalls[0]?.query).get("barbershop_id")).toBe(`eq.${input.shopId}`);
    expect(new URLSearchParams(appointmentCalls[1]?.query).get("offset")).toBe("1");
    const slotCall = calls.find((call) => call.path.endsWith("staff_free_slots"));
    expect(JSON.parse(slotCall?.body ?? "{}")).toEqual({ _professional: "p-id", _from: input.from, _to: input.to });
    const payload = inference.mock.calls[0]?.[0];
    expect(payload.model).toBe("openai/gpt-6.1-sol");
    expect(payload.input).toContain("P1");
    expect(payload.input).not.toContain("p-id");
    expect(payload.input).not.toContain("Profissional privado");
    expect(result.text).toContain("12:00");
  });
  it("não envia dados parciais à IA se o período ultrapassa o limite de leitura", async () => {
    const { client } = testClient(true, true);
    await expect(analyzeAgenda(client, "caller-id", input)).rejects.toThrow("período menor");
    expect(inference).not.toHaveBeenCalled();
  });
  it("mantém resultado parcial e não repete uma chamada incompleta", async () => {
    inference.mockImplementation(async () => (async function* () {
      yield { type: "response.output_text.delta", delta: "Resultado parcial" };
    })());
    const { client } = testClient(true);
    const result = await analyzeAgenda(client, "caller-id", input);
    expect(result.ok).toBe(false);
    expect(result.text).toBe("Resultado parcial");
    expect(inference).toHaveBeenCalledTimes(1);
  });
});