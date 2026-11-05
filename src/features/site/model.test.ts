import { describe, expect, it } from "vitest";
import { slugSchema } from "@/features/barbershops/schemas";
import { buildSiteData, collectImagePaths, getBookingAction, openStatus, readableForeground, safeExternalUrl } from "./model";
import { draftFrom, parsePriceToCents, parseSiteContent, siteDraftSchema } from "./schemas";

const identity = {
  name: "Barbearia Alpha",
  address: null,
  phone: null,
  whatsapp: null,
  email: null,
  primary_color: "#c8a24a",
  secondary_color: "#1a1a1a",
  logo_url: null,
};

describe("public site rules", () => {
  it("booking button opens WhatsApp with a ready message when the shop has WhatsApp", () => {
    const a = getBookingAction({ name: "Alpha", whatsapp: "11987654321", phone: "1133334444" });
    expect(a.kind).toBe("whatsapp");
    expect(a.href).toBe(`https://wa.me/5511987654321?text=${encodeURIComponent("Olá! Gostaria de agendar um horário na Alpha.")}`);
  });

  it("booking button falls back to phone, then to the contact section — never a fake reservation", () => {
    expect(getBookingAction({ name: "A", whatsapp: null, phone: "1133334444" })).toEqual({ kind: "phone", href: "tel:+551133334444" });
    expect(getBookingAction({ name: "A", whatsapp: null, phone: null })).toEqual({ kind: "contact", href: "#contato" });
  });

  it("only https social links reach the public page", () => {
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("http://instagram.com/x")).toBeNull();
    expect(safeExternalUrl("https://instagram.com/alpha")).toBe("https://instagram.com/alpha");
    expect(siteDraftSchema.shape.social.safeParse({ instagram: "javascript:alert(1)", facebook: "", tiktok: "", youtube: "" }).success).toBe(false);
  });

  it("picks readable text over the shop colors", () => {
    expect(readableForeground("#c8a24a")).toBe("dark");
    expect(readableForeground("#1a1a1a")).toBe("light");
  });

  it("reserves app paths so a shop slug can never hide a system page", () => {
    expect(slugSchema.safeParse("admin").success).toBe(false);
    expect(slugSchema.safeParse("painel").success).toBe(false);
    expect(slugSchema.safeParse("barbearia-alpha").success).toBe(true);
  });

  it("hides team and gallery until the owner adds content, and never invents data", () => {
    const site = buildSiteData({ ...identity, slug: "alpha", timezone: null, hours: [], services: [] }, parseSiteContent({}), {});
    expect(site.team).toEqual([]);
    expect(site.gallery).toEqual([]);
    expect(site.highlights).toEqual([]);
    expect(site.address).toBeNull();
    expect(site.heroUrl).toBeNull(); // template falls back to the bundled default photo
  });

  it("tolerates malformed stored content", () => {
    expect(parseSiteContent("oops").team).toEqual([]);
    expect(parseSiteContent({ gallery: [{ path: "" }, null, { path: "s/1.webp" }] }).gallery).toHaveLength(1);
  });

  it("editor starts from the pending draft when there is one", () => {
    expect(draftFrom(identity, { tagline: "Publicado" }, null).tagline).toBe("Publicado");
    expect(draftFrom(identity, { tagline: "Publicado" }, { ...identity, name: "Alpha Nova", tagline: "Rascunho" }).tagline).toBe("Rascunho");
  });

  it("collects every referenced image once", () => {
    const c = parseSiteContent({ hero_image: "s/h.webp", team: [{ name: "Zé", photo: "s/t.webp" }], gallery: [{ path: "s/h.webp" }] });
    expect(collectImagePaths(c, "s/logo.png").sort()).toEqual(["s/h.webp", "s/logo.png", "s/t.webp"]);
  });

  it("converts prices in reais to cents", () => {
    expect(parsePriceToCents("45")).toBe(4500);
    expect(parsePriceToCents("45,90")).toBe(4590);
    expect(parsePriceToCents("R$ 1.200,00")).toBe(120000);
    expect(parsePriceToCents("abc")).toBeNull();
  });

  it("shows open/closed status in the shop's timezone", () => {
    const hours = [{ weekday: 1, opens_at: "09:00:00", closes_at: "19:00:00", closed: false }];
    // Monday 2026-11-02 15:00 UTC = 12:00 in São Paulo
    expect(openStatus(hours, "America/Sao_Paulo", new Date("2026-11-02T15:00:00Z"))).toEqual({ open: true, label: "Aberto agora · até 19:00" });
    expect(openStatus(hours, "America/Sao_Paulo", new Date("2026-11-02T23:30:00Z"))?.open).toBe(false);
  });
});
