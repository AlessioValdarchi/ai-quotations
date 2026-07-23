import { describe, it, expect, vi, beforeEach } from "vitest";
import type { QuotePdfInput } from "./types.js";

const mockPdf = vi.fn();
const mockSetContent = vi.fn();
const mockPageClose = vi.fn();
const mockNewPage = vi.fn(() => ({
  setContent: mockSetContent,
  pdf: mockPdf,
  close: mockPageClose,
}));
const mockClose = vi.fn();
const mockLaunch = vi.fn(() => ({
  newPage: mockNewPage,
  close: mockClose,
}));

vi.mock("puppeteer", () => ({
  default: { launch: mockLaunch },
}));

function input(): QuotePdfInput {
  return {
    numeroPreventivo: "2026-001",
    data: "23/07/2026",
    clienteNome: "Mario Rossi",
    validitaGiorni: 30,
    righe: [{ descrizione: "Filtro aria", quantita: 1 }],
  };
}

// Il browser è un singleton a livello di modulo (per design, vedi generate-pdf.ts) — ogni
// test resetta la cache dei moduli e re-importa, così ogni test riparte con un singleton
// pulito invece di dipendere dall'ordine di esecuzione degli altri test (stesso problema
// discusso in embed.test.ts, risolto qui con vi.resetModules() invece di accettare lo stato
// condiviso, perché qui servono asserzioni precise sul numero di lanci del browser).
describe("generateQuotePdf", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPdf.mockResolvedValue(new Uint8Array([1, 2, 3]));
    vi.resetModules();
  });

  it("genera il PDF con setContent + page.pdf in formato a4 con background", async () => {
    const { generateQuotePdf } = await import("./generate-pdf.js");

    const buffer = await generateQuotePdf(input());

    expect(mockSetContent).toHaveBeenCalledWith(expect.stringContaining("Filtro aria"), expect.anything());
    expect(mockPdf).toHaveBeenCalledWith(expect.objectContaining({ format: "a4", printBackground: true }));
    expect(buffer).toBeInstanceOf(Buffer);
  });

  it("chiude sempre la pagina dopo la generazione", async () => {
    const { generateQuotePdf } = await import("./generate-pdf.js");

    await generateQuotePdf(input());

    expect(mockPageClose).toHaveBeenCalledTimes(1);
  });

  it("chiude la pagina anche se page.pdf lancia un errore", async () => {
    const { generateQuotePdf } = await import("./generate-pdf.js");
    mockPdf.mockRejectedValueOnce(new Error("boom"));

    await expect(generateQuotePdf(input())).rejects.toThrow("boom");
    expect(mockPageClose).toHaveBeenCalledTimes(1);
  });

  it("riusa lo stesso browser (singleton) su più chiamate", async () => {
    const { generateQuotePdf } = await import("./generate-pdf.js");

    await generateQuotePdf(input());
    await generateQuotePdf(input());

    expect(mockLaunch).toHaveBeenCalledTimes(1);
  });

  it("closePdfBrowser chiude il browser e permette un nuovo lancio dopo", async () => {
    const { generateQuotePdf, closePdfBrowser } = await import("./generate-pdf.js");

    await generateQuotePdf(input());
    await closePdfBrowser();
    await generateQuotePdf(input());

    expect(mockClose).toHaveBeenCalledTimes(1);
    expect(mockLaunch).toHaveBeenCalledTimes(2);
  });
});
