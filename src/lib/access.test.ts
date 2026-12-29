import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { safeRedirect } from "./access";

describe("safeRedirect", () => {
  it("keeps paths inside the app", () => {
    expect(safeRedirect("/convite/abc?x=1#y")).toBe("/convite/abc?x=1#y");
  });

  it.each([
    undefined,
    "",
    "https://attacker.example",
    "javascript:alert(1)",
    "//attacker.example",
    "/\\attacker.example",
    "/\t/attacker.example",
    "/\n/attacker.example",
  ])("refuses %j", (value) => {
    expect(safeRedirect(value)).toBe("/dashboard");
  });
});
