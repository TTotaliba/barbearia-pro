import { describe, expect, it } from "vitest";
import { createBarbershopSchema, formatPhone, slugify, slugSchema } from "./schemas";

const valid = {
  name: "Barbearia Centro",
  slug: "barbearia-centro",
  status: "active" as const,
  address: "",
  phone: "",
  whatsapp: "",
  email: "",
  ownerName: "João Silva",
  ownerEmail: "joao@exemplo.com",
};

describe("barbershop rules", () => {
  it("generates a slug without accents or spaces", () => {
    expect(slugify("  Barbearia São João!  ")).toBe("barbearia-sao-joao");
  });

  it("rejects slugs with uppercase, spaces or edge hyphens", () => {
    expect(slugSchema.safeParse("Barbearia Centro").success).toBe(false);
    expect(slugSchema.safeParse("-centro").success).toBe(false);
    expect(slugSchema.safeParse("centro-").success).toBe(false);
    expect(slugSchema.safeParse("barbearia-centro-2").success).toBe(true);
  });

  it("requires owner name and e-mail", () => {
    expect(createBarbershopSchema.safeParse({ ...valid, ownerEmail: "" }).success).toBe(false);
    expect(createBarbershopSchema.safeParse({ ...valid, ownerName: "" }).success).toBe(false);
    expect(createBarbershopSchema.safeParse(valid).success).toBe(true);
  });

  it("stores phone as digits only and rejects numbers without DDD", () => {
    const ok = createBarbershopSchema.parse({ ...valid, whatsapp: "(11) 98765-4321" });
    expect(ok.whatsapp).toBe("11987654321");
    expect(createBarbershopSchema.safeParse({ ...valid, phone: "98765-4321" }).success).toBe(false);
  });

  it("formats stored phones for display", () => {
    expect(formatPhone("11987654321")).toBe("(11) 98765-4321");
    expect(formatPhone("1133334444")).toBe("(11) 3333-4444");
  });
});
