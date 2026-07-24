import { describe, it, expect, vi, beforeEach } from "vitest";
import path from "node:path";
import type { CaselleRow, PollerDb } from "./mail-poller-db.js";
import type { LlmConfig } from "@ai-quotations/shared/llm";
import type { Db } from "@ai-quotations/shared/db";

// Chiave di test deterministica per la cifratura credenziali (decryptCredentials è ora reale).
process.env.CREDENTIALS_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");
const { encryptCredential } = await import("@ai-quotations/shared/crypto");

const mockProvider = {
  listUnread: vi.fn(),
  fetchMessage: vi.fn(),
  fetchAttachments: vi.fn(),
  createDraft: vi.fn(),
  addLabel: vi.fn(),
};

const mockClassifyEmail = vi.fn();
const mockProcessQuoteEmail = vi.fn().mockResolvedValue(undefined);

vi.mock("@ai-quotations/shared/mail", () => ({
  ImapMailProvider: vi.fn(() => mockProvider),
}));

vi.mock("@ai-quotations/shared/classifier", () => ({
  classifyEmail: mockClassifyEmail,
  QUOTE_CLASSES: ["preventivo_macchina", "preventivo_ricambio", "permuta"],
}));

vi.mock("@ai-quotations/shared/pipeline", () => ({
  processQuoteEmail: mockProcessQuoteEmail,
}));

vi.mock("node:fs/promises", () => ({
  mkdir: vi.fn().mockResolvedValue(undefined),
  writeFile: vi.fn().mockResolvedValue(undefined),
}));

const { pollAllCaselle } = await import("./mail-poller.js");
const { ImapMailProvider } = await import("@ai-quotations/shared/mail");
const fsPromises = await import("node:fs/promises");

// processQuoteEmail è mockato (testato a parte in generate-quote.test.ts) — qui serve solo
// un riferimento Db qualunque da passare attraverso pollAllCaselle/pollCasella.
const fakeDb = {} as Db;

const llmConfig = {
  primary: {
    provider: "groq",
    apiKey: "key",
    model: "llama-3.3-70b-versatile",
    baseURL: "https://api.groq.com/openai/v1",
  },
} as LlmConfig;

function makeCasella(overrides: Partial<CaselleRow> = {}): CaselleRow {
  return {
    id: 1,
    nome: "Preventivi Macchine",
    provider: "imap",
    indirizzo: "preventivi@rivenditore-test.it",
    host: "imap.example.com",
    port: 993,
    secure: true,
    credenzialiCifrate: encryptCredential("app-password"),
    cartella: "INBOX",
    cartellaDrafts: "[Gmail]/Bozze",
    cartellaInviati: "Sent",
    smtpHost: null,
    smtpPort: null,
    smtpSecure: true,
    smtpUser: null,
    credenzialiInvioCifrate: null,
    lookbackDays: 2,
    whitelistMittenti: [],
    attiva: true,
    ultimoErrore: null,
    ultimoPollAt: null,
    createdAt: new Date(),
    ...overrides,
  } as CaselleRow;
}

function makeFakeDb(overrides: Partial<PollerDb> = {}): PollerDb {
  return {
    getActiveCaselle: vi.fn().mockResolvedValue([]),
    insertEmailIfNew: vi.fn().mockResolvedValue(undefined),
    insertAllegato: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe("pollAllCaselle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClassifyEmail.mockResolvedValue({ class: "preventivo_macchina", confidence: 0.9 });
  });

  it("cicla su ogni casella attiva e chiama listUnread per ciascuna", async () => {
    const casellaA = makeCasella({ id: 1, nome: "A" });
    const casellaB = makeCasella({ id: 2, nome: "B" });
    mockProvider.listUnread.mockResolvedValue([]);
    const db = makeFakeDb({
      getActiveCaselle: vi.fn().mockResolvedValue([casellaA, casellaB]),
    });

    await pollAllCaselle(db, fakeDb, "/data/attachments", llmConfig);

    expect(mockProvider.listUnread).toHaveBeenCalledTimes(2);
  });

  it("salta il messaggio già presente (dedup) senza scaricare allegati", async () => {
    const casella = makeCasella();
    mockProvider.listUnread.mockResolvedValue([
      { id: "1", messageId: "<msg-1>", from: { address: "a@b.it" }, date: new Date() },
    ]);
    mockProvider.fetchMessage.mockResolvedValue({
      id: "1",
      messageId: "<msg-1>",
      from: { address: "a@b.it" },
      to: [],
      subject: "Preventivo",
      date: new Date(),
      text: "corpo",
      attachments: [],
    });
    const insertEmailIfNew = vi.fn().mockResolvedValue(undefined); // già presente
    const db = makeFakeDb({
      getActiveCaselle: vi.fn().mockResolvedValue([casella]),
      insertEmailIfNew,
    });

    await pollAllCaselle(db, fakeDb, "/data/attachments", llmConfig);

    expect(insertEmailIfNew).toHaveBeenCalledTimes(1);
    expect(mockProvider.fetchAttachments).not.toHaveBeenCalled();
  });

  it("per un'email nuova scarica gli allegati e li salva su disco + DB", async () => {
    const casella = makeCasella();
    mockProvider.listUnread.mockResolvedValue([
      { id: "1", messageId: "<msg-1>", from: { address: "a@b.it" }, date: new Date() },
    ]);
    mockProvider.fetchMessage.mockResolvedValue({
      id: "1",
      messageId: "<msg-1>",
      from: { address: "a@b.it" },
      to: [],
      subject: "Preventivo",
      date: new Date(),
      text: "corpo",
      attachments: [{ filename: "foto.jpg", contentType: "image/jpeg", size: 10 }],
    });
    mockProvider.fetchAttachments.mockResolvedValue([
      { filename: "foto.jpg", contentType: "image/jpeg", content: Buffer.from("bytes") },
    ]);
    const insertAllegato = vi.fn().mockResolvedValue(undefined);
    const db = makeFakeDb({
      getActiveCaselle: vi.fn().mockResolvedValue([casella]),
      insertEmailIfNew: vi.fn().mockResolvedValue({ id: 42 }),
      insertAllegato,
    });

    await pollAllCaselle(db, fakeDb, "/data/attachments", llmConfig);

    const expectedDir = path.join("/data/attachments", "1", "42");
    const expectedFilePath = path.join(expectedDir, "foto.jpg");
    expect(fsPromises.mkdir).toHaveBeenCalledWith(expectedDir, { recursive: true });
    expect(fsPromises.writeFile).toHaveBeenCalledWith(expectedFilePath, Buffer.from("bytes"));
    expect(insertAllegato).toHaveBeenCalledWith({
      emailId: 42,
      filename: "foto.jpg",
      contentType: "image/jpeg",
      size: 5,
      path: expectedFilePath,
    });
  });

  it("isola l'errore di una casella: le altre proseguono comunque", async () => {
    const casellaRotta = makeCasella({ id: 1, nome: "Rotta", host: undefined });
    const casellaOk = makeCasella({ id: 2, nome: "OK" });
    mockProvider.listUnread.mockResolvedValue([]);
    const db = makeFakeDb({
      getActiveCaselle: vi.fn().mockResolvedValue([casellaRotta, casellaOk]),
    });
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await pollAllCaselle(db, fakeDb, "/data/attachments", llmConfig);

    expect(consoleErrorSpy).toHaveBeenCalled();
    expect(mockProvider.listUnread).toHaveBeenCalledTimes(1); // solo la casella OK

    consoleErrorSpy.mockRestore();
  });

  it("ritenta listUnread su fallimento transitorio e poi procede", async () => {
    const casella = makeCasella();
    mockProvider.listUnread
      .mockRejectedValueOnce(new Error("connessione persa"))
      .mockResolvedValueOnce([]);
    const db = makeFakeDb({
      getActiveCaselle: vi.fn().mockResolvedValue([casella]),
    });

    await pollAllCaselle(db, fakeDb, "/data/attachments", llmConfig);

    expect(mockProvider.listUnread).toHaveBeenCalledTimes(2);
  });

  it("classifica prima dell'insert e scarta un'email non-preventivo (nessun insert, nessun allegato)", async () => {
    const casella = makeCasella();
    mockProvider.listUnread.mockResolvedValue([
      { id: "1", messageId: "<msg-spam>", from: { address: "spam@example.com" }, date: new Date() },
    ]);
    mockProvider.fetchMessage.mockResolvedValue({
      id: "1",
      messageId: "<msg-spam>",
      from: { address: "spam@example.com" },
      to: [],
      subject: "Offerta imperdibile",
      date: new Date(),
      text: "Compra ora",
      attachments: [],
    });
    mockClassifyEmail.mockResolvedValue({ class: "spam", confidence: 0.99 });
    const insertEmailIfNew = vi.fn().mockResolvedValue({ id: 1 });
    const db = makeFakeDb({
      getActiveCaselle: vi.fn().mockResolvedValue([casella]),
      insertEmailIfNew,
    });

    await pollAllCaselle(db, fakeDb, "/data/attachments", llmConfig);

    expect(mockClassifyEmail).toHaveBeenCalledWith(llmConfig, {
      subject: "Offerta imperdibile",
      body: "Compra ora",
    });
    expect(insertEmailIfNew).not.toHaveBeenCalled();
    expect(mockProvider.fetchAttachments).not.toHaveBeenCalled();
  });

  it("inserisce un'email di classe preventivo con la classificazione valorizzata", async () => {
    const casella = makeCasella();
    mockProvider.listUnread.mockResolvedValue([
      { id: "1", messageId: "<msg-1>", from: { address: "a@b.it" }, date: new Date() },
    ]);
    mockProvider.fetchMessage.mockResolvedValue({
      id: "1",
      messageId: "<msg-1>",
      from: { address: "a@b.it" },
      to: [],
      subject: "Preventivo trattore",
      date: new Date(),
      text: "Vorrei un preventivo",
      attachments: [],
    });
    mockClassifyEmail.mockResolvedValue({ class: "preventivo_macchina", confidence: 0.95 });
    const insertEmailIfNew = vi.fn().mockResolvedValue({ id: 1 });
    const db = makeFakeDb({
      getActiveCaselle: vi.fn().mockResolvedValue([casella]),
      insertEmailIfNew,
    });

    await pollAllCaselle(db, fakeDb, "/data/attachments", llmConfig);

    expect(insertEmailIfNew).toHaveBeenCalledWith(
      expect.objectContaining({ classificazione: "preventivo_macchina" }),
    );
  });

  it("marca come letta (\\Seen) un'email scartata come non-preventivo, per non riclassificarla al giro dopo", async () => {
    const casella = makeCasella();
    mockProvider.listUnread.mockResolvedValue([
      { id: "1", messageId: "<msg-spam>", from: { address: "spam@example.com" }, date: new Date() },
    ]);
    mockProvider.fetchMessage.mockResolvedValue({
      id: "1",
      messageId: "<msg-spam>",
      from: { address: "spam@example.com" },
      to: [],
      subject: "Offerta imperdibile",
      date: new Date(),
      text: "Compra ora",
      attachments: [],
    });
    mockClassifyEmail.mockResolvedValue({ class: "spam", confidence: 0.99 });
    const db = makeFakeDb({ getActiveCaselle: vi.fn().mockResolvedValue([casella]) });

    await pollAllCaselle(db, fakeDb, "/data/attachments", llmConfig);

    expect(mockProvider.addLabel).toHaveBeenCalledWith("1", "\\Seen");
  });

  it("marca come letta (\\Seen) un'email preventivo dopo averla inserita ed elaborata", async () => {
    const casella = makeCasella();
    mockProvider.listUnread.mockResolvedValue([
      { id: "1", messageId: "<msg-1>", from: { address: "a@b.it" }, date: new Date() },
    ]);
    mockProvider.fetchMessage.mockResolvedValue({
      id: "1",
      messageId: "<msg-1>",
      from: { address: "a@b.it" },
      to: [],
      subject: "Preventivo trattore",
      date: new Date(),
      text: "Vorrei un preventivo",
      attachments: [],
    });
    mockClassifyEmail.mockResolvedValue({ class: "preventivo_macchina", confidence: 0.95 });
    const db = makeFakeDb({
      getActiveCaselle: vi.fn().mockResolvedValue([casella]),
      insertEmailIfNew: vi.fn().mockResolvedValue({ id: 1 }),
    });

    await pollAllCaselle(db, fakeDb, "/data/attachments", llmConfig);

    expect(mockProvider.addLabel).toHaveBeenCalledWith("1", "\\Seen");
  });

  it("marca come letta (\\Seen) anche un'email preventivo già duplicata", async () => {
    const casella = makeCasella();
    mockProvider.listUnread.mockResolvedValue([
      { id: "1", messageId: "<msg-1>", from: { address: "a@b.it" }, date: new Date() },
    ]);
    mockProvider.fetchMessage.mockResolvedValue({
      id: "1",
      messageId: "<msg-1>",
      from: { address: "a@b.it" },
      to: [],
      subject: "Preventivo trattore",
      date: new Date(),
      text: "Vorrei un preventivo",
      attachments: [],
    });
    mockClassifyEmail.mockResolvedValue({ class: "preventivo_macchina", confidence: 0.95 });
    const db = makeFakeDb({
      getActiveCaselle: vi.fn().mockResolvedValue([casella]),
      insertEmailIfNew: vi.fn().mockResolvedValue(undefined), // già presente
    });

    await pollAllCaselle(db, fakeDb, "/data/attachments", llmConfig);

    expect(mockProvider.addLabel).toHaveBeenCalledWith("1", "\\Seen");
  });

  it("passa cartellaDrafts della casella (es. Gmail localizzato) al MailProvider", async () => {
    const casella = makeCasella({ cartellaDrafts: "[Gmail]/Bozze" });
    mockProvider.listUnread.mockResolvedValue([]);
    const db = makeFakeDb({ getActiveCaselle: vi.fn().mockResolvedValue([casella]) });

    await pollAllCaselle(db, fakeDb, "/data/attachments", llmConfig);

    expect(ImapMailProvider).toHaveBeenCalledWith(
      expect.objectContaining({ cartellaDrafts: "[Gmail]/Bozze" }),
    );
  });

  it("chiama processQuoteEmail (T4.3) dopo l'inserimento di un'email preventivo nuova", async () => {
    const casella = makeCasella();
    mockProvider.listUnread.mockResolvedValue([
      { id: "1", messageId: "<msg-1>", from: { address: "a@b.it" }, date: new Date() },
    ]);
    mockProvider.fetchMessage.mockResolvedValue({
      id: "1",
      messageId: "<msg-1>",
      from: { address: "a@b.it" },
      to: [],
      subject: "Preventivo trattore",
      date: new Date(),
      text: "Vorrei un preventivo",
      attachments: [],
    });
    mockClassifyEmail.mockResolvedValue({ class: "preventivo_macchina", confidence: 0.95 });
    const db = makeFakeDb({
      getActiveCaselle: vi.fn().mockResolvedValue([casella]),
      insertEmailIfNew: vi.fn().mockResolvedValue({ id: 42 }),
    });

    await pollAllCaselle(db, fakeDb, "/data/attachments", llmConfig);

    expect(mockProcessQuoteEmail).toHaveBeenCalledWith(fakeDb, llmConfig, mockProvider, "/data/attachments", {
      emailId: 42,
      casellaId: casella.id,
      mittente: "a@b.it",
      oggetto: "Preventivo trattore",
      corpo: "Vorrei un preventivo",
      classe: "preventivo_macchina",
      classificationConfidence: 0.95,
    });
  });

  it("NON chiama processQuoteEmail per un'email scartata (non-preventivo) o duplicata", async () => {
    const casella = makeCasella();
    mockProvider.listUnread.mockResolvedValue([
      { id: "1", messageId: "<msg-spam>", from: { address: "spam@example.com" }, date: new Date() },
    ]);
    mockProvider.fetchMessage.mockResolvedValue({
      id: "1",
      messageId: "<msg-spam>",
      from: { address: "spam@example.com" },
      to: [],
      subject: "Offerta imperdibile",
      date: new Date(),
      text: "Compra ora",
      attachments: [],
    });
    mockClassifyEmail.mockResolvedValue({ class: "spam", confidence: 0.99 });
    const db = makeFakeDb({ getActiveCaselle: vi.fn().mockResolvedValue([casella]) });

    await pollAllCaselle(db, fakeDb, "/data/attachments", llmConfig);

    expect(mockProcessQuoteEmail).not.toHaveBeenCalled();
  });
});
