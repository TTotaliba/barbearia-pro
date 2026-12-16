import { describe, expect, it } from "vitest";
import { passwordSetupRedirect } from "./redirects";

describe("passwordSetupRedirect", () => {
  it("uses the received application origin, not caller-supplied data", () => {
    expect(passwordSetupRedirect("https://barberpro.example/_serverFn/action?payload=ignored")).toBe(
      "https://barberpro.example/definir-senha",
    );
  });

  it("allows HTTP only for local development", () => {
    expect(passwordSetupRedirect("http://localhost:8080/_serverFn/action")).toBe("http://localhost:8080/definir-senha");
    expect(() => passwordSetupRedirect("http://attacker.example/_serverFn/action")).toThrow("Origem da aplicação inválida.");
  });
});
