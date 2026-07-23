import { describe, it, expect } from "vitest";
import { calculateLinePrice } from "./calculate-price.js";
import type { ProductPricingInfo } from "./types.js";

function ricambio(overrides: Partial<ProductPricingInfo> = {}): ProductPricingInfo {
  return { id: 1, tipo: "ricambio", prezzoListino: 100, ...overrides };
}

function macchina(overrides: Partial<ProductPricingInfo> = {}): ProductPricingInfo {
  return { id: 2, tipo: "macchina", prezzoListino: 50000, ...overrides };
}

describe("calculateLinePrice", () => {
  it("non applica mai sconto sulle macchine anche con un cliente scontato", () => {
    const result = calculateLinePrice(macchina(), 1, 20);

    expect(result.scontoApplicato).toBe(0);
    expect(result.prezzoUnitarioNetto).toBe(50000);
  });

  it("applica per intero lo sconto cliente su un ricambio se sotto il tetto", () => {
    const result = calculateLinePrice(ricambio({ prezzoListino: 100 }), 1, 5);

    expect(result.scontoApplicato).toBe(5);
    expect(result.prezzoUnitarioNetto).toBe(95);
  });

  it("tronca lo sconto cliente al tetto massimo (10%) su un ricambio", () => {
    const result = calculateLinePrice(ricambio({ prezzoListino: 100 }), 1, 25);

    expect(result.scontoClienteRichiesto).toBe(25);
    expect(result.scontoApplicato).toBe(10);
    expect(result.prezzoUnitarioNetto).toBe(90);
  });

  it("non applica sconto se il cliente non è noto (default 0)", () => {
    const result = calculateLinePrice(ricambio({ prezzoListino: 100 }), 1);

    expect(result.scontoApplicato).toBe(0);
    expect(result.prezzoUnitarioNetto).toBe(100);
  });

  it("moltiplica il netto per la quantità richiesta nell'imponibile", () => {
    const result = calculateLinePrice(ricambio({ prezzoListino: 100 }), 3, 5);

    expect(result.prezzoUnitarioNetto).toBe(95);
    expect(result.imponibile).toBe(285);
  });

  it("calcola l'IVA al 22% sull'imponibile e il totale imponibile+IVA", () => {
    const result = calculateLinePrice(ricambio({ prezzoListino: 100 }), 1, 0);

    expect(result.imponibile).toBe(100);
    expect(result.iva).toBe(22);
    expect(result.totale).toBe(122);
  });

  it("arrotonda a 2 decimali importi con frazioni di centesimo", () => {
    const result = calculateLinePrice(ricambio({ prezzoListino: 11.4 }), 2, 3);

    // 11.4 * 0.97 = 11.058 -> 11.06 netto; 11.06*2 = 22.12 imponibile
    expect(result.prezzoUnitarioNetto).toBe(11.06);
    expect(result.imponibile).toBe(22.12);
  });

  it("lancia un errore se la quantità non è positiva", () => {
    expect(() => calculateLinePrice(ricambio(), 0, 5)).toThrow();
    expect(() => calculateLinePrice(ricambio(), -1, 5)).toThrow();
  });
});
