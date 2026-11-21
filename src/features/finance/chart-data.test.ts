import { describe, expect, it } from "vitest";
import { entrySeries } from "./chart-data";

describe("financial chart series", () => {
  it("keeps paid income and expenses separate, without pending or cancelled entries", () => {
    expect(entrySeries([
      { entry_date: "2026-11-21", type: "income", status: "paid", amount: 45.9 },
      { entry_date: "2026-11-21", type: "income", status: "paid", amount: 0.1 },
      { entry_date: "2026-11-20", type: "expense", status: "paid", amount: 25 },
      { entry_date: "2026-11-21", type: "income", status: "pending", amount: 30 },
      { entry_date: "2026-11-21", type: "expense", status: "cancelled", amount: 999 },
    ])).toEqual([
      { date: "2026-11-20", income: 0, expense: 25 },
      { date: "2026-11-21", income: 46, expense: 0 },
    ]);
  });
  it("does not invent financial movement for an empty period", () => {
    expect(entrySeries([])).toEqual([]);
  });
});