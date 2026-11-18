import { describe, expect, it } from "vitest";
import { parseAmount, periodRange, shiftAnchor, summarize } from "./model";

describe("summarize", () => {
  it("counts only paid entries in income, expense and balance; pending apart; cancelled ignored", () => {
    const s = summarize([
      { type: "income", status: "paid", amount: "45.90" },
      { type: "income", status: "paid", amount: 0.1 },
      { type: "income", status: "pending", amount: "30.00" },
      { type: "income", status: "cancelled", amount: "999.00" },
      { type: "expense", status: "paid", amount: "20.00" },
      { type: "expense", status: "pending", amount: "5.50" },
    ]);
    expect(s).toEqual({ income: 46, expense: 20, balance: 26, pendingIncome: 30, pendingExpense: 5.5 });
  });
});

describe("periodRange", () => {
  it("week runs Monday to Sunday", () => {
    expect(periodRange("week", "2026-11-18")).toEqual({ from: "2026-11-16", to: "2026-11-22" });
    expect(periodRange("week", "2026-11-22")).toEqual({ from: "2026-11-16", to: "2026-11-22" });
  });
  it("month covers the whole month", () => {
    expect(periodRange("month", "2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });
  it("custom range is reordered when inverted", () => {
    expect(periodRange("custom", "2026-11-18", { from: "2026-11-30", to: "2026-11-01" })).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  });
  it("shifts month across year", () => {
    expect(shiftAnchor("month", "2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("parseAmount", () => {
  it("accepts Brazilian and dotted formats", () => {
    expect(parseAmount("1.234,56")).toBe(1234.56);
    expect(parseAmount("45,9")).toBe(45.9);
    expect(parseAmount("45.90")).toBe(45.9);
    expect(parseAmount("R$ 30")).toBe(30);
  });
  it("rejects zero, negatives and 3 decimals", () => {
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("-5")).toBeNull();
    expect(parseAmount("1,234")).toBeNull();
  });
});
