import { describe, it, expect, vi, beforeEach } from "vitest";

const mockClient = {
  connect: vi.fn().mockResolvedValue(undefined),
  logout: vi.fn().mockResolvedValue(undefined),
  getMailboxLock: vi.fn().mockResolvedValue({ release: vi.fn() }),
  search: vi.fn(),
  fetch: vi.fn(),
  fetchOne: vi.fn(),
  append: vi.fn(),
  messageFlagsAdd: vi.fn(),
  messageDelete: vi.fn(),
};

vi.mock("imapflow", () => ({
  ImapFlow: vi.fn(() => mockClient),
}));

vi.mock("mailparser", () => ({
  simpleParser: vi.fn(),
}));

const { ImapMailProvider } = await import("./imap-adapter.js");
const { simpleParser } = await import("mailparser");

function makeProvider(
  overrides: Partial<{ lookbackDays: number; whitelistMittenti: string[]; cartellaDrafts: string }> = {},
) {
  return new ImapMailProvider({
    host: "imap.test",
    port: 993,
    secure: true,
    auth: { user: "u@example.com", pass: "p" },
    cartella: "INBOX",
    cartellaDrafts: overrides.cartellaDrafts ?? "Drafts",
    lookbackDays: overrides.lookbackDays ?? 2,
    whitelistMittenti: overrides.whitelistMittenti ?? [],
  });
}

describe("ImapMailProvider.listUnread", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.getMailboxLock.mockResolvedValue({ release: vi.fn() });
  });

  it("searches with SINCE computed from lookbackDays and seen:false", async () => {
    mockClient.search.mockResolvedValue([]);
    const provider = makeProvider({ lookbackDays: 2 });

    await provider.listUnread();

    expect(mockClient.connect).toHaveBeenCalledTimes(1);
    expect(mockClient.getMailboxLock).toHaveBeenCalledWith("INBOX");
    expect(mockClient.search).toHaveBeenCalledTimes(1);
    const [criteria, options] = mockClient.search.mock.calls[0];
    expect(criteria.seen).toBe(false);
    expect(options).toEqual({ uid: true });

    const expectedSince = new Date();
    expectedSince.setDate(expectedSince.getDate() - 2);
    expect(criteria.since.toDateString()).toBe(expectedSince.toDateString());
    expect(mockClient.logout).toHaveBeenCalledTimes(1);
  });

  it("returns empty array without fetching when search finds nothing", async () => {
    mockClient.search.mockResolvedValue([]);
    const provider = makeProvider();

    const result = await provider.listUnread();

    expect(result).toEqual([]);
    expect(mockClient.fetch).not.toHaveBeenCalled();
  });

  it("maps envelope fields into MailMessageSummary", async () => {
    mockClient.search.mockResolvedValue([1]);
    mockClient.fetch.mockImplementation(async function* () {
      yield {
        uid: 1,
        envelope: {
          from: [{ name: "Cliente Rossi", address: "rossi@example.com" }],
          messageId: "<msg-1@example.com>",
          subject: "Preventivo trattore",
          date: new Date("2026-07-20T09:00:00Z"),
        },
      };
    });
    const provider = makeProvider();

    const result = await provider.listUnread();

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: "1",
      messageId: "<msg-1@example.com>",
      from: { name: "Cliente Rossi", address: "rossi@example.com" },
      subject: "Preventivo trattore",
    });
  });

  it("filters out senders not in whitelistMittenti", async () => {
    mockClient.search.mockResolvedValue([1, 2]);
    mockClient.fetch.mockImplementation(async function* () {
      yield {
        uid: 1,
        envelope: { from: [{ address: "ok@fornitore-test.it" }], messageId: "<1>", date: new Date() },
      };
      yield {
        uid: 2,
        envelope: { from: [{ address: "sconosciuto@altrodominio.it" }], messageId: "<2>", date: new Date() },
      };
    });
    const provider = makeProvider({ whitelistMittenti: ["fornitore-test.it"] });

    const result = await provider.listUnread();

    expect(result).toHaveLength(1);
    expect(result[0].from.address).toBe("ok@fornitore-test.it");
  });

  it("does not filter when whitelistMittenti is empty", async () => {
    mockClient.search.mockResolvedValue([1]);
    mockClient.fetch.mockImplementation(async function* () {
      yield {
        uid: 1,
        envelope: { from: [{ address: "chiunque@dominio.it" }], messageId: "<1>", date: new Date() },
      };
    });
    const provider = makeProvider({ whitelistMittenti: [] });

    const result = await provider.listUnread();

    expect(result).toHaveLength(1);
  });

  it("releases the mailbox lock and logs out even if search throws", async () => {
    const release = vi.fn();
    mockClient.getMailboxLock.mockResolvedValue({ release });
    mockClient.search.mockRejectedValue(new Error("network error"));
    const provider = makeProvider();

    await expect(provider.listUnread()).rejects.toThrow("network error");

    expect(release).toHaveBeenCalledTimes(1);
    expect(mockClient.logout).toHaveBeenCalledTimes(1);
  });
});

describe("ImapMailProvider.fetchMessage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.getMailboxLock.mockResolvedValue({ release: vi.fn() });
  });

  it("parses the raw source with mailparser and maps fields", async () => {
    mockClient.fetchOne.mockResolvedValue({ source: Buffer.from("raw-rfc822") });
    vi.mocked(simpleParser).mockResolvedValue({
      messageId: "<msg-1@example.com>",
      from: { value: [{ name: "Cliente Rossi", address: "rossi@example.com" }] },
      to: { value: [{ address: "preventivi@rivenditore-test.it" }] },
      subject: "Preventivo trattore",
      date: new Date("2026-07-20T09:00:00Z"),
      text: "Vorrei un preventivo",
      html: false,
      attachments: [
        { filename: "foto.jpg", contentType: "image/jpeg", size: 2048, content: Buffer.from("x") },
      ],
    } as never);

    const provider = makeProvider();
    const result = await provider.fetchMessage("1");

    expect(mockClient.fetchOne).toHaveBeenCalledWith("1", { source: true }, { uid: true });
    expect(result.id).toBe("1");
    expect(result.from.address).toBe("rossi@example.com");
    expect(result.to).toEqual([{ name: undefined, address: "preventivi@rivenditore-test.it" }]);
    expect(result.attachments).toEqual([{ filename: "foto.jpg", contentType: "image/jpeg", size: 2048 }]);
  });

  it("throws when the message is not found", async () => {
    mockClient.fetchOne.mockResolvedValue(false);
    const provider = makeProvider();

    await expect(provider.fetchMessage("999")).rejects.toThrow("999");
  });

  it("handles mailparser returning an array of AddressObject for to (multiple To: headers)", async () => {
    mockClient.fetchOne.mockResolvedValue({ source: Buffer.from("raw-rfc822") });
    vi.mocked(simpleParser).mockResolvedValue({
      messageId: "<msg-2@example.com>",
      from: { value: [{ address: "rossi@example.com" }] },
      to: [
        { value: [{ address: "preventivi@rivenditore-test.it" }] },
        { value: [{ address: "backup@rivenditore-test.it" }] },
      ],
      subject: "Preventivo",
      date: new Date(),
      attachments: [],
    } as never);

    const provider = makeProvider();
    const result = await provider.fetchMessage("2");

    expect(result.to).toEqual([
      { name: undefined, address: "preventivi@rivenditore-test.it" },
      { name: undefined, address: "backup@rivenditore-test.it" },
    ]);
  });
});

describe("ImapMailProvider.fetchAttachments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.getMailboxLock.mockResolvedValue({ release: vi.fn() });
  });

  it("returns attachment content buffers", async () => {
    mockClient.fetchOne.mockResolvedValue({ source: Buffer.from("raw-rfc822") });
    vi.mocked(simpleParser).mockResolvedValue({
      attachments: [
        { filename: "foto.jpg", contentType: "image/jpeg", content: Buffer.from("bytes") },
      ],
    } as never);

    const provider = makeProvider();
    const result = await provider.fetchAttachments("1");

    expect(result).toHaveLength(1);
    expect(result[0].filename).toBe("foto.jpg");
    expect(Buffer.isBuffer(result[0].content)).toBe(true);
  });
});

describe("ImapMailProvider.createDraft", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.getMailboxLock.mockResolvedValue({ release: vi.fn() });
  });

  it("appends to Drafts with the \Draft flag and returns the UID", async () => {
    mockClient.append.mockResolvedValue({ destination: "Drafts", uid: 42 });
    const provider = makeProvider();

    const result = await provider.createDraft({
      to: "cliente@example.com",
      subject: "RE: Preventivo",
      text: "In allegato il preventivo.",
      attachments: [],
    });

    expect(result).toEqual({ draftId: "42" });
    expect(mockClient.append).toHaveBeenCalledTimes(1);
    const [mailbox, content, flags] = mockClient.append.mock.calls[0];
    expect(mailbox).toBe("Drafts");
    expect(content).toContain("To: cliente@example.com");
    expect(content).toContain("Subject: RE: Preventivo");
    expect(flags).toEqual(["\\Draft"]);
    // createDraft non deve aprire un lock di mailbox (append lavora su un path a sé)
    expect(mockClient.getMailboxLock).not.toHaveBeenCalled();
  });

  it("throws if append does not return a UID", async () => {
    mockClient.append.mockResolvedValue(false);
    const provider = makeProvider();

    await expect(
      provider.createDraft({ to: "a@b.it", subject: "S", text: "T", attachments: [] }),
    ).rejects.toThrow();
  });

  it("appends to the configured cartellaDrafts (es. Gmail [Gmail]/Drafts)", async () => {
    mockClient.append.mockResolvedValue({ destination: "[Gmail]/Drafts", uid: 1 });
    const provider = makeProvider({ cartellaDrafts: "[Gmail]/Drafts" });

    await provider.createDraft({ to: "a@b.it", subject: "S", text: "T", attachments: [] });

    const [mailbox] = mockClient.append.mock.calls[0];
    expect(mailbox).toBe("[Gmail]/Drafts");
  });

  it("include un allegato come parte MIME separata con il content-type corretto", async () => {
    mockClient.append.mockResolvedValue({ destination: "Drafts", uid: 2 });
    const provider = makeProvider();

    await provider.createDraft({
      to: "a@b.it",
      subject: "Preventivo",
      text: "In allegato il preventivo.",
      attachments: [{ filename: "preventivo.pdf", content: Buffer.from("%PDF-1.4"), contentType: "application/pdf" }],
    });

    const [, content] = mockClient.append.mock.calls[0];
    expect(content).toContain("preventivo.pdf");
    expect(content).toContain("application/pdf");
  });

  it("codifica correttamente un oggetto con caratteri accentati (niente corruzione UTF-8)", async () => {
    mockClient.append.mockResolvedValue({ destination: "Drafts", uid: 3 });
    const provider = makeProvider();

    await provider.createDraft({ to: "a@b.it", subject: "Città è pronta", text: "T", attachments: [] });

    const [, content] = mockClient.append.mock.calls[0];
    expect(content).toMatch(/Subject: =\?UTF-8\?/);
  });
});

describe("ImapMailProvider.addLabel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.getMailboxLock.mockResolvedValue({ release: vi.fn() });
  });

  it("adds the label as an IMAP keyword via messageFlagsAdd", async () => {
    mockClient.messageFlagsAdd.mockResolvedValue(true);
    const provider = makeProvider();

    await provider.addLabel("7", "elaborato-ai");

    expect(mockClient.messageFlagsAdd).toHaveBeenCalledWith("7", ["elaborato-ai"], { uid: true });
  });
});

describe("ImapMailProvider.deleteDraft", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.getMailboxLock.mockResolvedValue({ release: vi.fn() });
  });

  it("deletes the draft by UID from the configured Drafts folder", async () => {
    mockClient.messageDelete.mockResolvedValue(true);
    const provider = makeProvider({ cartellaDrafts: "[Gmail]/Bozze" });

    await provider.deleteDraft("42");

    expect(mockClient.getMailboxLock).toHaveBeenCalledWith("[Gmail]/Bozze");
    expect(mockClient.messageDelete).toHaveBeenCalledWith("42", { uid: true });
  });

  it("releases the lock even if messageDelete throws", async () => {
    const release = vi.fn();
    mockClient.getMailboxLock.mockResolvedValue({ release });
    mockClient.messageDelete.mockRejectedValue(new Error("boom"));
    const provider = makeProvider();

    await expect(provider.deleteDraft("1")).rejects.toThrow("boom");
    expect(release).toHaveBeenCalled();
  });
});
