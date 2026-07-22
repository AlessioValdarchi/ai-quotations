import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Db } from "@ai-quotations/shared/db";

const mockEmbedQuery = vi.fn();
vi.mock("./embed.js", () => ({
  embedQuery: mockEmbedQuery,
}));

const { searchCatalog } = await import("./search.js");

const fakeRows = [
  { id: 1, codice: "MS-001", marca: "Stihl", modello: "MS 170", descrizione: "Motosega leggera", distance: 0.1 },
];

function makeFakeDb() {
  const limit = vi.fn().mockResolvedValue(fakeRows);
  const orderBy = vi.fn(() => ({ limit }));
  const where = vi.fn(() => ({ orderBy }));
  const from = vi.fn(() => ({ where }));
  const select = vi.fn(() => ({ from }));
  return { db: { select } as unknown as Db, select, from, where, orderBy, limit };
}

describe("searchCatalog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEmbedQuery.mockResolvedValue([0.1, 0.2, 0.3]);
  });

  it("embeds the query text and returns the top-k rows ordered by distance", async () => {
    const { db, orderBy, limit } = makeFakeDb();

    const result = await searchCatalog(db, "motosega leggera per potatura", 3);

    expect(mockEmbedQuery).toHaveBeenCalledWith("motosega leggera per potatura");
    expect(orderBy).toHaveBeenCalledTimes(1);
    expect(limit).toHaveBeenCalledWith(3);
    expect(result).toEqual(fakeRows);
  });

  it("defaults k to 5 when not provided", async () => {
    const { db, limit } = makeFakeDb();

    await searchCatalog(db, "trattore compatto");

    expect(limit).toHaveBeenCalledWith(5);
  });
});
