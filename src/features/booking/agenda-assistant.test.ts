import { describe, expect, it } from "vitest";
import { agendaAssistantSchema, agendaModelContext, requireAgendaOwner } from "./agenda-assistant";

const base = { shopId: "81753a48-c2c1-4b9a-896f-ad4207a6aafc", challenge: "Distribuir melhor os horários livres", from: "2026-12-21", to: "2026-12-27" };

describe("assistente de agenda", () => {
  it("aceita até sete dias e rejeita períodos maiores ou invertidos", () => {
    expect(agendaAssistantSchema.safeParse(base).success).toBe(true);
    expect(agendaAssistantSchema.safeParse({ ...base, to: "2026-12-28" }).success).toBe(false);
    expect(agendaAssistantSchema.safeParse({ ...base, to: "2026-12-20" }).success).toBe(false);
  });
  it("rejeita datas inexistentes e desafios vazios", () => {
    expect(agendaAssistantSchema.safeParse({ ...base, from: "2026-02-30" }).success).toBe(false);
    expect(agendaAssistantSchema.safeParse({ ...base, challenge: "   " }).success).toBe(false);
  });
  it("exige permissão confirmada de dono", () => {
    expect(() => requireAgendaOwner(true)).not.toThrow();
    expect(() => requireAgendaOwner(false)).toThrow("Somente o dono");
    expect(() => requireAgendaOwner(null)).toThrow("Somente o dono");
  });
  it("projeta apenas horários e aliases, sem identificadores ou dados pessoais", () => {
    const professional = { id: "private-id", name: "Nome privado", slot_minutes: 30, accepts_bookings: true, freeSlots: [{ slot_start: "2026-12-21T15:00:00Z", slot_end: "2026-12-21T15:30:00Z" }] };
    const appointment = { barber_id: professional.id, starts_at: "2026-12-21T14:00:00Z", ends_at: "2026-12-21T14:30:00Z", status: "confirmed" as const, client_name: "Cliente privado", phone: "11999999999", notes: "nota privada", public_token: "token privado", price_cents: 4000 };
    const context = agendaModelContext("America/Sao_Paulo", [professional], [appointment]);
    const serialized = JSON.stringify(context);
    for (const value of [professional.id, professional.name, appointment.client_name, appointment.phone, appointment.notes, appointment.public_token, "price_cents"]) expect(serialized).not.toContain(value);
    expect(context.professionals[0]?.label).toBe("P1");
    expect(context.professionals[0]?.freeSlots[0]?.start).toBe("2026-12-21 12:00");
    expect(context.professionals[0]?.intervalMinutes).toBe(30);
  });
  it("só cancelado e não compareceu deixam de ocupar horários", () => {
    const appointments = (["scheduled", "confirmed", "completed", "cancel_requested", "cancelled", "no_show"] as const).map((status) => ({ barber_id: "p", starts_at: "2026-12-21T14:00:00Z", ends_at: "2026-12-21T14:30:00Z", status }));
    const context = agendaModelContext("America/Sao_Paulo", [{ id: "p", slot_minutes: 30, accepts_bookings: true, freeSlots: [] }], appointments);
    expect(context.professionals[0]?.appointments.map((appointment) => appointment.occupiesSlot)).toEqual([true, true, true, true, false, false]);
  });
});