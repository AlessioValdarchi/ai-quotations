import { describe, it, expect, vi, beforeEach } from "vitest";

const mockExtractor = vi.fn();
const mockPipeline = vi.fn().mockResolvedValue(mockExtractor);

vi.mock("@huggingface/transformers", () => ({
  pipeline: mockPipeline,
  env: { cacheDir: null, allowLocalModels: true, allowRemoteModels: true },
}));

const { embedPassages, embedQuery } = await import("./embed.js");

function fakeOutput(vectors: number[][]) {
  return { tolist: () => vectors };
}

// Nota d'ordine: la pipeline è un singleton a livello di modulo (per design, vedi embed.ts) —
// una volta creata resta creata per tutta l'esecuzione del file di test. Questo primo test
// verifica la creazione singola; i successivi presuppongono che sia già stata creata e
// controllano solo gli argomenti passati all'extractor ad ogni chiamata.
describe("embed (singleton pipeline)", () => {
  beforeEach(() => {
    mockExtractor.mockReset();
  });

  it("creates the pipeline only once across multiple embed calls", async () => {
    mockExtractor.mockResolvedValue(fakeOutput([[0.1, 0.2]]));

    await embedPassages(["a"]);
    await embedPassages(["b"]);
    await embedQuery("c");

    expect(mockPipeline).toHaveBeenCalledTimes(1);
  });
});

describe("embedPassages", () => {
  beforeEach(() => {
    mockExtractor.mockReset();
  });

  it("prefixes each text with 'passage: ' and calls extractor with mean pooling + normalize", async () => {
    mockExtractor.mockResolvedValue(fakeOutput([[0.1, 0.2], [0.3, 0.4]]));

    const result = await embedPassages(["Same Dorado3 90 CVT", "Stihl MS 291"]);

    expect(mockExtractor).toHaveBeenCalledWith(
      ["passage: Same Dorado3 90 CVT", "passage: Stihl MS 291"],
      { pooling: "mean", normalize: true },
    );
    expect(result).toEqual([[0.1, 0.2], [0.3, 0.4]]);
  });
});

describe("embedQuery", () => {
  beforeEach(() => {
    mockExtractor.mockReset();
  });

  it("prefixes the text with 'query: ' and returns a single vector", async () => {
    mockExtractor.mockResolvedValue(fakeOutput([[0.5, 0.6]]));

    const result = await embedQuery("motosega leggera per potatura");

    expect(mockExtractor).toHaveBeenCalledWith(
      ["query: motosega leggera per potatura"],
      { pooling: "mean", normalize: true },
    );
    expect(result).toEqual([0.5, 0.6]);
  });
});
