import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AgendaAssistant } from "./agenda-assistant";

const { suggest } = vi.hoisted(() => ({ suggest: vi.fn() }));
vi.mock("@/lib/agenda-assistant.functions", () => ({ suggestAgendaAdjustments: suggest }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));

function openAssistant() {
  render(<QueryClientProvider client={new QueryClient()}><AgendaAssistant shopId="81753a48-c2c1-4b9a-896f-ad4207a6aafc" today="2026-12-21" /></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Analisar agenda" }));
}
beforeEach(() => suggest.mockReset());

describe("formulário do assistente", () => {
  it("envia o desafio validado e apresenta sugestões sem oferecer aplicação automática", async () => {
    suggest.mockResolvedValue({ ok: true, text: "P1 tem um horário livre às 12:00.", timezone: "America/Sao_Paulo", from: "2026-12-21", to: "2026-12-27", appointmentCount: 1, freeSlotCount: 1, professionals: [{ label: "P1", name: "Barbeiro de teste" }] });
    openAssistant();
    fireEvent.change(screen.getByLabelText("Qual é o desafio da agenda?"), { target: { value: "Quero aproveitar os horários livres." } });
    fireEvent.submit(screen.getByRole("button", { name: "Gerar sugestões" }).closest("form")!);
    expect(await screen.findByText("Sugestões para sua agenda")).toBeInTheDocument();
    expect(screen.getByText("P1 tem um horário livre às 12:00.")).toBeInTheDocument();
    expect(suggest).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: /aplicar/i })).not.toBeInTheDocument();
  });
  it("preserva o desafio após falha e não repete a geração automaticamente", async () => {
    suggest.mockResolvedValue({ ok: false, text: "", error: "A IA está ocupada." });
    openAssistant();
    const challenge = screen.getByLabelText("Qual é o desafio da agenda?");
    fireEvent.change(challenge, { target: { value: "Quero distribuir melhor os atendimentos." } });
    fireEvent.submit(screen.getByRole("button", { name: "Gerar sugestões" }).closest("form")!);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("A IA está ocupada."));
    expect(challenge).toHaveValue("Quero distribuir melhor os atendimentos.");
    expect(suggest).toHaveBeenCalledTimes(1);
  });
});