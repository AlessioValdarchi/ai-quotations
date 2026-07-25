import { describe, it, expect, vi, beforeEach } from "vitest";

const fakeGmail = {
  users: {
    messages: {
      list: vi.fn(),
      get: vi.fn(),
      modify: vi.fn(),
      send: vi.fn(),
      attachments: { get: vi.fn() },
    },
    drafts: { create: vi.fn(), delete: vi.fn() },
  },
};
vi.mock("./oauth.js", () => ({ gmailClientFor: () => fakeGmail }));

const { GmailMailProvider } = await import("./gmail-adapter.js");

const creds = { clientId: "id", clientSecret: "sec", refreshToken: "rt" };
const opts = { lookbackDays: 2, whitelistMittenti: [] as string[], cartella: undefined, cartellaDrafts: undefined };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GmailMailProvider.listUnread", () => {
  it("query is:unread + newer_than={lookback}d e ritorna i summary", async () => {
    fakeGmail.users.messages.list.mockResolvedValue({ data: { messages: [{ id: "m1" }] } });
    fakeGmail.users.messages.get.mockResolvedValue({
      data: {
        id: "m1",
        payload: {
          headers: [
            { name: "Message-ID", value: "<abc@x>" },
            { name: "From", value: "Mario Rossi <mario@x.it>" },
            { name: "Subject", value: "Preventivo" },
            { name: "Date", value: "Wed, 22 Jul 2026 10:00:00 +0000" },
          ],
        },
      },
    });

    const p = new GmailMailProvider(creds, { ...opts, lookbackDays: 2 });
    const res = await p.listUnread();

    expect(fakeGmail.users.messages.list).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "me", q: expect.stringContaining("is:unread newer_than:2d") }),
    );
    expect(res).toEqual([
      { id: "m1", messageId: "<abc@x>", from: { name: "Mario Rossi", address: "mario@x.it" }, subject: "Preventivo", date: new Date("Wed, 22 Jul 2026 10:00:00 +0000") },
    ]);
  });

  it("aggiunge il filtro whitelist mittenti alla query", async () => {
    fakeGmail.users.messages.list.mockResolvedValue({ data: { messages: [] } });
    const p = new GmailMailProvider(creds, { ...opts, whitelistMittenti: ["a@x.it", "b@x.it"] });
    await p.listUnread();
    expect(fakeGmail.users.messages.list).toHaveBeenCalledWith(
      expect.objectContaining({ q: expect.stringContaining("from:(a@x.it OR b@x.it)") }),
    );
  });

  it("applica il filtro cartella (label:) alla query", async () => {
    fakeGmail.users.messages.list.mockResolvedValue({ data: { messages: [] } });
    const p = new GmailMailProvider(creds, { ...opts, cartella: "INBOX" });
    await p.listUnread();
    expect(fakeGmail.users.messages.list).toHaveBeenCalledWith(
      expect.objectContaining({ q: expect.stringContaining("label:INBOX") }),
    );
  });
});

describe("GmailMailProvider.fetchMessage", () => {
  it("estrae text/subject/from/to/allegati-meta dal payload full", async () => {
    fakeGmail.users.messages.get.mockResolvedValue({
      data: {
        id: "m1",
        payload: {
          headers: [
            { name: "Message-ID", value: "<abc@x>" },
            { name: "From", value: "mario@x.it" },
            { name: "To", value: "noi@x.it" },
            { name: "Subject", value: "Preventivo" },
            { name: "Date", value: "Wed, 22 Jul 2026 10:00:00 +0000" },
          ],
          mimeType: "multipart/mixed",
          parts: [
            { mimeType: "text/plain", body: { data: Buffer.from("Ciao").toString("base64url") } },
            { mimeType: "application/pdf", filename: "doc.pdf", body: { attachmentId: "att1", size: 1234 } },
          ],
        },
      },
    });

    const p = new GmailMailProvider(creds, opts);
    const msg = await p.fetchMessage("m1");

    expect(msg.text).toBe("Ciao");
    expect(msg.subject).toBe("Preventivo");
    expect(msg.from).toEqual({ address: "mario@x.it" });
    expect(msg.attachments).toEqual([{ filename: "doc.pdf", contentType: "application/pdf", size: 1234 }]);
  });

  it("estrae tutti i destinatari da un To multi-indirizzo", async () => {
    fakeGmail.users.messages.get.mockResolvedValue({
      data: {
        id: "m1",
        payload: {
          headers: [
            { name: "From", value: "mario@x.it" },
            { name: "To", value: "Mario <a@x.it>, Lucia <b@y.it>" },
          ],
          mimeType: "text/plain",
          body: { data: Buffer.from("Ciao").toString("base64url") },
        },
      },
    });

    const p = new GmailMailProvider(creds, opts);
    const msg = await p.fetchMessage("m1");

    expect(msg.to).toEqual([
      { name: "Mario", address: "a@x.it" },
      { name: "Lucia", address: "b@y.it" },
    ]);
  });
});

describe("GmailMailProvider.fetchAttachments", () => {
  it("scarica i byte degli allegati", async () => {
    fakeGmail.users.messages.get.mockResolvedValue({
      data: {
        id: "m1",
        payload: {
          headers: [],
          parts: [{ mimeType: "application/pdf", filename: "doc.pdf", body: { attachmentId: "att1", size: 3 } }],
        },
      },
    });
    fakeGmail.users.messages.attachments.get.mockResolvedValue({
      data: { data: Buffer.from("PDF").toString("base64url") },
    });

    const p = new GmailMailProvider(creds, opts);
    const res = await p.fetchAttachments("m1");

    expect(fakeGmail.users.messages.attachments.get).toHaveBeenCalledWith({ userId: "me", messageId: "m1", id: "att1" });
    expect(res).toEqual([{ filename: "doc.pdf", contentType: "application/pdf", content: Buffer.from("PDF") }]);
  });

  it("decodifica gli allegati inline (body.data, senza attachmentId) senza chiamare attachments.get", async () => {
    fakeGmail.users.messages.get.mockResolvedValue({
      data: {
        id: "m1",
        payload: {
          headers: [],
          parts: [{ mimeType: "text/plain", filename: "note.txt", body: { data: Buffer.from("hi").toString("base64url") } }],
        },
      },
    });

    const p = new GmailMailProvider(creds, opts);
    const res = await p.fetchAttachments("m1");

    expect(fakeGmail.users.messages.attachments.get).not.toHaveBeenCalled();
    expect(res).toEqual([{ filename: "note.txt", contentType: "text/plain", content: Buffer.from("hi") }]);
  });
});

describe("GmailMailProvider.createDraft", () => {
  it("crea una bozza con MIME raw base64url", async () => {
    fakeGmail.users.drafts.create.mockResolvedValue({ data: { id: "d1" } });
    const p = new GmailMailProvider(creds, opts);
    const res = await p.createDraft({ to: "a@b.it", subject: "S", text: "T", attachments: [] });
    expect(res).toEqual({ draftId: "d1" });
    const arg = fakeGmail.users.drafts.create.mock.calls[0][0];
    expect(arg.userId).toBe("me");
    expect(typeof arg.requestBody.message.raw).toBe("string");
    const decoded = Buffer.from(arg.requestBody.message.raw, "base64url").toString("utf8");
    expect(decoded).toContain("Subject: S");
  });
});

describe("GmailMailProvider.deleteDraft", () => {
  it("elimina la bozza per id", async () => {
    fakeGmail.users.drafts.delete.mockResolvedValue({});
    const p = new GmailMailProvider(creds, opts);
    await p.deleteDraft("d1");
    expect(fakeGmail.users.drafts.delete).toHaveBeenCalledWith({ userId: "me", id: "d1" });
  });
});

describe("GmailMailProvider.addLabel", () => {
  it("mappa \\Seen su removeLabelIds UNREAD", async () => {
    fakeGmail.users.messages.modify.mockResolvedValue({});
    const p = new GmailMailProvider(creds, opts);
    await p.addLabel("m1", "\\Seen");
    expect(fakeGmail.users.messages.modify).toHaveBeenCalledWith({
      userId: "me",
      id: "m1",
      requestBody: { removeLabelIds: ["UNREAD"] },
    });
  });
});
