import { describe, expect, it } from "vitest";
import { getBookingAction } from "@/features/site/model";
import { serviceSchema } from "@/features/site/schemas";
import { bookingWhatsappMessage, cancelWhatsappMessage, groupSlotsByDay, occupiesSlot, STATUS_LABEL, waUrl, zonedParts, zonedTimeToUtc, type PublicAppointment } from "./model";
import { validateWeekday } from "./schedule";

const appt: PublicAppointment = {
  code: "AB12CD", token: "t", status: "scheduled", starts_at: "2026-11-10T12:30:00.000Z", ends_at: "2026-11-10T13:00:00.000Z",
  client_name: "João Silva", service_name: "Corte", price_cents: 4000, professional: "Rafael",
  shop: { name: "Alpha", slug: "alpha", whatsapp: "11987654321", phone: null, timezone: "America/Sao_Paulo" },
};

describe("booking rules", () => {
  it("uses the shop time zone (São Paulo is UTC-3)", () => {
    expect(zonedTimeToUtc("2026-11-10", "09:30", "America/Sao_Paulo").toISOString()).toBe("2026-11-10T12:30:00.000Z");
    expect(zonedParts("2026-11-10T12:30:00Z", "America/Sao_Paulo")).toMatchObject({ dateKey: "2026-11-10", time: "09:30" });
    const g = groupSlotsByDay(["2026-11-11T02:30:00Z"], "America/Sao_Paulo");
    expect([...g.keys()]).toEqual(["2026-11-10"]);
  });

  it("has the six statuses; only cancelled and no-show free the slot", () => {
    expect(Object.keys(STATUS_LABEL)).toHaveLength(6);
    expect(STATUS_LABEL.scheduled).toBe("Pendente de confirmação");
    expect(occupiesSlot("scheduled")).toBe(true);
    expect(occupiesSlot("confirmed")).toBe(true);
    expect(occupiesSlot("cancel_requested")).toBe(true);
    expect(occupiesSlot("cancelled")).toBe(false);
  });

  it("WhatsApp message carries name, service, barber, date, time and code via wa.me", () => {
    const msg = bookingWhatsappMessage(appt);
    for (const part of ["João Silva", "Corte", "Rafael", "10/11/2026", "09:30", "AB12CD"]) expect(msg).toContain(part);
    expect(cancelWhatsappMessage(appt)).toContain("cancelamento");
    expect(waUrl("11987654321", "oi")).toBe("https://wa.me/5511987654321?text=oi");
  });

  it("booking button opens the online flow when the shop takes online bookings", () => {
    expect(getBookingAction({ name: "A", whatsapp: "11987654321", phone: null, slug: "alpha", onlineBooking: true })).toEqual({ kind: "online", href: "/alpha/agendar" });
  });

  it("service duration is optional", () => {
    expect(serviceSchema.safeParse({ name: "Corte", description: "", price: "40", duration_min: "", active: true }).success).toBe(true);
  });

  it("breaks must sit inside working hours", () => {
    const base = { works: true, start: "09:00", end: "18:00", hasBreak: true, breakStart: "12:00", breakEnd: "13:00" };
    expect(validateWeekday(base)).toBeNull();
    expect(validateWeekday({ ...base, breakEnd: "19:00" })).not.toBeNull();
    expect(validateWeekday({ ...base, end: "08:00" })).not.toBeNull();
  });
});
