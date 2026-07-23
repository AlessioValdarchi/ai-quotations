import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Db } from "@ai-quotations/shared/db";
import type { ExtractedProductLine } from "@ai-quotations/shared/extraction";

const mockEmbedQuery = vi.fn();
vi.mock("../embeddings/embed.js", () => ({
  embedQuery: mockEmbedQuery,
}));

const { matchCatalog } = await import("./match.js");

// Chain "universale": from/innerJoin/where/limit ritornano sempre lo stesso oggetto
// (qualunque sia l'ordine/combinazione usata dal codice), e l'oggetto è thenable —
// risolve a `rows` quando awaited, come una vera query drizzle.
function makeChain(rows: unknown[]) {
  const chain: Record<string, unknown> = {
    from: vi.fn(() => chain),
    innerJoin: vi.fn(() => chain),
    where: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    then: (resolve: (v: unknown[]) => void) => resolve(rows),
  };
  return chain;
}

function line(overrides: Partial<ExtractedProductLine> = {}): ExtractedProductLine {
  return { descrizioneLibera: "prodotto generico", quantita: 1, ...overrides };
}

describe("matchCatalog", () => {
  let mockSelect: ReturnType<typeof vi.fn>;
  let db: Db;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSelect = vi.fn();
    db = { select: mockSelect } as unknown as Db;
  });

  it("short-circuits on an exact code match without touching embeddings or ranking", async () => {
    mockSelect.mockReturnValueOnce(
      makeChain([{ id: 99, codice: "FA-005", marca: "Filtro Agri", modello: "FA-500", descrizione: "Filtro aria" }]),
    );

    const result = await matchCatalog(
      db,
      line({ descrizioneLibera: "filtro aria codice FA-005" }),
      "ricambio",
    );

    expect(result).toEqual([
      {
        prodotto: { id: 99, codice: "FA-005", marca: "Filtro Agri", modello: "FA-500", descrizione: "Filtro aria" },
        score: 1,
        signals: { exactCode: true, textScore: 1, semanticScore: 1 },
      },
    ]);
    expect(mockEmbedQuery).not.toHaveBeenCalled();
    expect(mockSelect).toHaveBeenCalledTimes(1);
  });

  it("ranks macchina candidates combining text and semantic score", async () => {
    mockEmbedQuery.mockResolvedValue([0.1, 0.2, 0.3]);
    mockSelect.mockReturnValueOnce(
      makeChain([
        { id: 1, codice: "MS-003", marca: "Stihl", modello: "MS 291", descrizione: "Motosega professionale", distance: 0.1 },
        { id: 2, codice: "RE-006", marca: "Honda", modello: "HRX 476C", descrizione: "Rasaerba semovente", distance: 0.5 },
      ]),
    );

    const result = await matchCatalog(
      db,
      line({ marca: "Stihl", modello: "MS 291", descrizioneLibera: "motosega Stihl MS 291" }),
      "macchina",
    );

    expect(result[0].prodotto.codice).toBe("MS-003");
    expect(result[0].signals.textScore).toBe(1);
    expect(result[0].signals.semanticScore).toBeCloseTo(0.9, 5);
    expect(result[0].score).toBeGreaterThan(result[1].score);
  });

  it("resolves the machine first for a ricambio target, then filters candidates by compatibility", async () => {
    mockEmbedQuery.mockResolvedValue([0.1, 0.2, 0.3]);
    mockSelect
      .mockReturnValueOnce(
        // ranking macchina: New Holland T5.100 risolta con alta confidenza
        makeChain([
          { id: 10, codice: "TR-006", marca: "New Holland", modello: "T5.100", descrizione: "Trattore 100 CV", distance: 0.05 },
        ]),
      )
      .mockReturnValueOnce(
        // ricambi compatibili con TR-006
        makeChain([
          { id: 20, codice: "FA-005", marca: "Filtro Agri", modello: "FA-500", descrizione: "Filtro aria per motore benzina/diesel", distance: 0.1 },
          { id: 21, codice: "FO-004", marca: "Filtro Agri", modello: "FO-400", descrizione: "Filtro olio motore per trattore", distance: 0.3 },
        ]),
      );

    const result = await matchCatalog(
      db,
      line({ marca: "New Holland", modello: "T5.100", descrizioneLibera: "filtro aria" }),
      "ricambio",
    );

    expect(result[0].prodotto.codice).toBe("FA-005");
    expect(result[0].signals.compatibile).toBe(true);
    expect(result[0].score).toBeLessThan(1); // scalato dalla confidenza macchina
    expect(mockSelect).toHaveBeenCalledTimes(2);
  });

  it("falls back to all ricambi (no compatibility filter) when the machine can't be resolved confidently", async () => {
    mockEmbedQuery.mockResolvedValue([0.1, 0.2, 0.3]);
    mockSelect
      .mockReturnValueOnce(
        // nessuna macchina simile: distanza alta, nessun overlap testuale
        makeChain([
          { id: 1, codice: "TR-001", marca: "Same", modello: "Dorado3 90 CVT", descrizione: "Trattore frutteto", distance: 0.95 },
        ]),
      )
      .mockReturnValueOnce(
        makeChain([
          { id: 30, codice: "CT-002", marca: "Oregon", modello: "Catena 3/8\" 40cm", descrizione: "Catena motosega", distance: 0.2 },
        ]),
      );

    const result = await matchCatalog(
      db,
      line({ descrizioneLibera: "qualche ricambio non identificato" }),
      "ricambio",
    );

    expect(result[0].signals.compatibile).toBe(false);
    expect(mockSelect).toHaveBeenCalledTimes(2);
  });
});
