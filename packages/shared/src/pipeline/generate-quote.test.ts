import { describe, it, expect, vi, beforeEach } from "vitest";
import path from "node:path";
import type { Db } from "../db/index.js";
import type { PriceBreakdown } from "../pricing/types.js";
import type { ProcessQuoteEmailInput } from "./generate-quote.js";

const mockExtractEmailData = vi.fn();
const mockMatchCatalog = vi.fn();
const mockCalculatePriceForProduct = vi.fn();
const mockGenerateDraftEmail = vi.fn();
const mockGenerateQuotePdf = vi.fn();

vi.mock("../extraction/extract.js", () => ({ extractEmailData: mockExtractEmailData }));
vi.mock("../matching/match.js", () => ({ matchCatalog: mockMatchCatalog }));
vi.mock("../pricing/quote-engine.js", () => ({ calculatePriceForProduct: mockCalculatePriceForProduct }));
vi.mock("../draft/generate-draft.js", () => ({ generateDraftEmail: mockGenerateDraftEmail }));
vi.mock("../pdf/generate-pdf.js", () => ({ generateQuotePdf: mockGenerateQuotePdf }));
vi.mock("node:fs/promises", () => ({
  mkdir: vi.fn().mockResolvedValue(undefined),
  writeFile: vi.fn().mockResolvedValue(undefined),
}));

const { processQuoteEmail } = await import("./generate-quote.js");
const fsPromises = await import("node:fs/promises");

const llmConfig = {
  primary: { provider: "groq", apiKey: "key", model: "llama-3.3-70b-versatile", baseURL: "https://api.groq.com/openai/v1" },
} as never;

function makePrezzo(totale = 25.5): PriceBreakdown {
  return {
    prodottoId: 1,
    quantita: 1,
    prezzoListinoUnitario: 20,
    scontoClienteRichiesto: 0,
    scontoApplicato: 0,
    prezzoUnitarioNetto: 20.9,
    imponibile: 20.9,
    iva: 4.6,
    totale,
  };
}

function makeMatch(codice = "FA-002") {
  return {
    prodotto: { id: 1, codice, marca: "Stihl", modello: "MS 170", descrizione: null },
    score: 0.9,
    signals: { exactCode: false, textScore: 0.9, semanticScore: 0.9 },
  };
}

function makeProvider() {
  return {
    listUnread: vi.fn(),
    fetchMessage: vi.fn(),
    fetchAttachments: vi.fn(),
    createDraft: vi.fn().mockResolvedValue({ draftId: "1" }),
    addLabel: vi.fn(),
  };
}

function makeDb() {
  const setWhere = vi.fn().mockResolvedValue(undefined);
  const set = vi.fn(() => ({ where: setWhere }));
  const insertReturning = vi.fn().mockResolvedValue([{ id: 7 }]);
  const values = vi.fn(() => ({ returning: insertReturning }));
  const insert = vi.fn(() => ({ values }));
  const update = vi.fn(() => ({ set }));
  const selectLimit = vi.fn().mockResolvedValue([{ cartellaDrafts: "Drafts" }]);
  const selectWhere = vi.fn(() => ({ limit: selectLimit }));
  const selectFrom = vi.fn(() => ({ where: selectWhere }));
  const select = vi.fn(() => ({ from: selectFrom }));
  return { insert, update, select, _set: set, _setWhere: setWhere, _insertReturning: insertReturning } as unknown as Db & {
    _set: typeof set;
    _setWhere: typeof setWhere;
    _insertReturning: typeof insertReturning;
  };
}

function input(overrides: Partial<ProcessQuoteEmailInput> = {}): ProcessQuoteEmailInput {
  return {
    emailId: 1,
    casellaId: 3,
    mittente: "cliente@example.com",
    oggetto: "Preventivo filtro aria",
    corpo: "Vorrei un preventivo",
    classe: "preventivo_ricambio",
    classificationConfidence: 0.9,
    ...overrides,
  };
}

describe("processQuoteEmail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExtractEmailData.mockResolvedValue({
      prodotti: [{ descrizioneLibera: "Filtro aria", quantita: 1 }],
      urgente: false,
    });
    mockMatchCatalog.mockResolvedValue([makeMatch()]);
    mockCalculatePriceForProduct.mockResolvedValue(makePrezzo());
    mockGenerateDraftEmail.mockResolvedValue({ oggetto: "RE: Preventivo", corpo: "corpo bozza" });
    mockGenerateQuotePdf.mockResolvedValue(Buffer.from("%PDF-1.4"));
  });

  it("percorso pulito: risolve, prezza, genera bozza+PDF e marca l'email elaborata", async () => {
    const db = makeDb();
    const provider = makeProvider();

    await processQuoteEmail(db, llmConfig, provider, "/data/attachments", input());

    expect(mockMatchCatalog).toHaveBeenCalledWith(db, expect.objectContaining({ descrizioneLibera: "Filtro aria" }), "ricambio");
    expect(mockCalculatePriceForProduct).toHaveBeenCalledWith(db, { prodottoId: 1, quantita: 1 });
    expect(provider.createDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "cliente@example.com",
        subject: "RE: Preventivo",
        text: "corpo bozza",
        attachments: [expect.objectContaining({ contentType: "application/pdf" })],
      }),
    );
    expect(db._set).toHaveBeenCalledWith(expect.objectContaining({ stato: "elaborato" }));
  });

  it("salva il PDF su disco sotto attachmentsDir/preventivi/{casellaId}", async () => {
    const db = makeDb();
    const provider = makeProvider();

    await processQuoteEmail(db, llmConfig, provider, "/data/attachments", input({ casellaId: 3 }));

    const expectedDir = path.join("/data/attachments", "preventivi", "3");
    expect(fsPromises.mkdir).toHaveBeenCalledWith(expectedDir, { recursive: true });
    expect(fsPromises.writeFile).toHaveBeenCalledWith(expect.stringContaining(expectedDir), Buffer.from("%PDF-1.4"));
  });

  it("riga senza match: crea comunque bozza mista e segna l'email in escalation", async () => {
    mockMatchCatalog.mockResolvedValue([]);
    const db = makeDb();
    const provider = makeProvider();

    await processQuoteEmail(db, llmConfig, provider, "/data/attachments", input());

    expect(mockCalculatePriceForProduct).not.toHaveBeenCalled();
    expect(provider.createDraft).toHaveBeenCalledTimes(1);
    expect(db._set).toHaveBeenCalledWith(expect.objectContaining({ stato: "escalation" }));
  });

  it("permuta: sempre escalation anche se la riga è risolta e prezzata", async () => {
    const db = makeDb();
    const provider = makeProvider();

    await processQuoteEmail(db, llmConfig, provider, "/data/attachments", input({ classe: "permuta" }));

    expect(provider.createDraft).toHaveBeenCalledTimes(1);
    expect(db._set).toHaveBeenCalledWith(expect.objectContaining({ stato: "escalation" }));
  });

  it("usa il target 'macchina' per preventivo_macchina e permuta, 'ricambio' solo per preventivo_ricambio", async () => {
    const db = makeDb();
    const provider = makeProvider();

    await processQuoteEmail(db, llmConfig, provider, "/data/attachments", input({ classe: "preventivo_macchina" }));

    expect(mockMatchCatalog).toHaveBeenCalledWith(db, expect.anything(), "macchina");
  });
});
