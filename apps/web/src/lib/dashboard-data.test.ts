import { describe, it, expect } from "vitest";
import { deriveColonna, assertCasellaVisibile, ForbiddenCasella } from "./dashboard-data";

describe("deriveColonna", () => {
  it("escalation email -> da_verificare (a prescindere dal preventivo)", () => {
    expect(deriveColonna("escalation", "bozza")).toBe("da_verificare");
    expect(deriveColonna("escalation", null)).toBe("da_verificare");
  });
  it("preventivo approvato -> approvati", () => {
    expect(deriveColonna("elaborato", "approvato")).toBe("approvati");
  });
  it("preventivo inviato -> inviati (T5.6)", () => {
    expect(deriveColonna("elaborato", "inviato")).toBe("inviati");
  });
  it("preventivo bozza -> pronti", () => {
    expect(deriveColonna("elaborato", "bozza")).toBe("pronti");
  });
  it("nessun preventivo -> ricevute", () => {
    expect(deriveColonna("nuovo", null)).toBe("ricevute");
  });
});

describe("assertCasellaVisibile (guard dettaglio)", () => {
  it("admin (visibleIds null) può vedere qualunque casella", () => {
    expect(() => assertCasellaVisibile(null, 42)).not.toThrow();
  });
  it("operatore vede solo le caselle assegnate", () => {
    expect(() => assertCasellaVisibile([5, 8], 5)).not.toThrow();
    expect(() => assertCasellaVisibile([5, 8], 9)).toThrow(ForbiddenCasella);
  });
  it("operatore senza caselle non vede nulla (fail closed)", () => {
    expect(() => assertCasellaVisibile([], 5)).toThrow(ForbiddenCasella);
  });
});
