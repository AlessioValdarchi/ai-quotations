import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Db } from "@ai-quotations/shared/db";
import { calculatePriceForProduct } from "./quote-engine.js";

function makeChain(rows: unknown[]) {
  const chain: Record<string, unknown> = {
    from: vi.fn(() => chain),
    where: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    then: (resolve: (v: unknown[]) => void) => resolve(rows),
  };
  return chain;
}

describe("calculatePriceForProduct", () => {
  let mockSelect: ReturnType<typeof vi.fn>;
  let db: Db;

  beforeEach(() => {
    mockSelect = vi.fn();
    db = { select: mockSelect } as unknown as Db;
  });

  it("calcola il prezzo per un prodotto attivo senza cliente noto", async () => {
    mockSelect.mockReturnValueOnce(
      makeChain([{ id: 1, tipo: "ricambio", prezzoListino: "100.00", attivo: true }]),
    );

    const result = await calculatePriceForProduct(db, { prodottoId: 1, quantita: 2 });

    expect(result?.scontoApplicato).toBe(0);
    expect(result?.imponibile).toBe(200);
    expect(mockSelect).toHaveBeenCalledTimes(1);
  });

  it("applica lo sconto del cliente quando clienteId è fornito", async () => {
    mockSelect
      .mockReturnValueOnce(makeChain([{ id: 1, tipo: "ricambio", prezzoListino: "100.00", attivo: true }]))
      .mockReturnValueOnce(makeChain([{ scontoPercentuale: "5.00" }]));

    const result = await calculatePriceForProduct(db, { prodottoId: 1, quantita: 1, clienteId: 7 });

    expect(result?.scontoApplicato).toBe(5);
    expect(result?.prezzoUnitarioNetto).toBe(95);
    expect(mockSelect).toHaveBeenCalledTimes(2);
  });

  it("ritorna undefined se il prodotto non esiste", async () => {
    mockSelect.mockReturnValueOnce(makeChain([]));

    const result = await calculatePriceForProduct(db, { prodottoId: 999, quantita: 1 });

    expect(result).toBeUndefined();
  });

  it("ritorna undefined se il prodotto non è attivo", async () => {
    mockSelect.mockReturnValueOnce(
      makeChain([{ id: 1, tipo: "ricambio", prezzoListino: "100.00", attivo: false }]),
    );

    const result = await calculatePriceForProduct(db, { prodottoId: 1, quantita: 1 });

    expect(result).toBeUndefined();
  });
});
