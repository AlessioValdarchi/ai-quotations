import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("./oauth.js", () => ({ getGraphAccessToken: async () => "TOKEN" }));

const { GraphMailProvider, buildGraphMessage } = await import("./graph-adapter.js");

const creds = { clientId: "i", clientSecret: "s", refreshToken: "rt", tenantId: "consumers" };
const opts = { lookbackDays: 2, whitelistMittenti: [] as string[], cartella: undefined, cartellaDrafts: undefined };

// Risposta fetch fittizia. contentType JSON di default; per delete/patch/send passa status 204/202.
function res(body: unknown, { status = 200, json = true }: { status?: number; json?: boolean } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => (json ? "application/json" : "") },
    json: async () => body,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  };
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

// URL + init dell'ultima (o n-esima) chiamata fetch.
function callUrl(i = 0): string {
  return String(fetchMock.mock.calls[i][0]);
}

describe("GraphMailProvider.listUnread", () => {
  it("filtra isRead=false + receivedDateTime, cartella di default Inbox, e mappa i summary", async () => {
    fetchMock.mockResolvedValueOnce(
      res({
        value: [
          {
            id: "m1",
            internetMessageId: "<abc@x>",
            from: { emailAddress: { name: "Mario Rossi", address: "mario@x.it" } },
            subject: "Preventivo",
            receivedDateTime: "2026-07-22T10:00:00Z",
          },
        ],
      }),
    );
    const p = new GraphMailProvider(creds, opts);
    const out = await p.listUnread();

    const url = decodeURIComponent(callUrl());
    expect(url).toContain("/me/mailFolders/Inbox/messages");
    expect(url).toContain("isRead eq false");
    expect(url).toContain("receivedDateTime ge");
    expect(out).toEqual([
      { id: "m1", messageId: "<abc@x>", from: { name: "Mario Rossi", address: "mario@x.it" }, subject: "Preventivo", date: new Date("2026-07-22T10:00:00Z") },
    ]);
  });

  it("aggiunge il filtro whitelist mittenti", async () => {
    fetchMock.mockResolvedValueOnce(res({ value: [] }));
    const p = new GraphMailProvider(creds, { ...opts, whitelistMittenti: ["a@x.it", "b@y.it"] });
    await p.listUnread();
    const url = decodeURIComponent(callUrl());
    expect(url).toContain("from/emailAddress/address eq 'a@x.it'");
    expect(url).toContain("from/emailAddress/address eq 'b@y.it'");
  });

  it("usa la cartella configurata", async () => {
    fetchMock.mockResolvedValueOnce(res({ value: [] }));
    const p = new GraphMailProvider(creds, { ...opts, cartella: "Archive" });
    await p.listUnread();
    expect(decodeURIComponent(callUrl())).toContain("/me/mailFolders/Archive/messages");
  });
});

describe("GraphMailProvider.fetchMessage", () => {
  it("estrae text/subject/from/to e i meta allegati (hasAttachments -> 2ª GET)", async () => {
    fetchMock
      .mockResolvedValueOnce(
        res({
          id: "m1",
          internetMessageId: "<abc@x>",
          from: { emailAddress: { address: "mario@x.it" } },
          toRecipients: [{ emailAddress: { name: "Mario", address: "a@x.it" } }, { emailAddress: { address: "b@y.it" } }],
          subject: "Preventivo",
          receivedDateTime: "2026-07-22T10:00:00Z",
          body: { contentType: "text", content: "Ciao" },
          hasAttachments: true,
        }),
      )
      .mockResolvedValueOnce(res({ value: [{ name: "doc.pdf", contentType: "application/pdf", size: 1234 }] }));

    const p = new GraphMailProvider(creds, opts);
    const msg = await p.fetchMessage("m1");

    expect(msg.text).toBe("Ciao");
    expect(msg.subject).toBe("Preventivo");
    expect(msg.from).toEqual({ address: "mario@x.it" });
    expect(msg.to).toEqual([{ name: "Mario", address: "a@x.it" }, { address: "b@y.it" }]);
    expect(msg.attachments).toEqual([{ filename: "doc.pdf", contentType: "application/pdf", size: 1234 }]);
  });

  it("body HTML -> campo html, niente 2ª GET se hasAttachments=false", async () => {
    fetchMock.mockResolvedValueOnce(
      res({ id: "m1", from: { emailAddress: { address: "x@y.it" } }, body: { contentType: "html", content: "<b>hi</b>" }, hasAttachments: false }),
    );
    const p = new GraphMailProvider(creds, opts);
    const msg = await p.fetchMessage("m1");
    expect(msg.html).toBe("<b>hi</b>");
    expect(msg.text).toBeUndefined();
    expect(msg.attachments).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("GraphMailProvider.fetchAttachments", () => {
  it("scarica i byte dei fileAttachment e salta quelli senza contentBytes", async () => {
    fetchMock.mockResolvedValueOnce(
      res({
        value: [
          { name: "doc.pdf", contentType: "application/pdf", contentBytes: Buffer.from("PDF").toString("base64") },
          { name: "linked", contentType: "application/octet-stream" }, // referenceAttachment: niente byte -> skip
        ],
      }),
    );
    const p = new GraphMailProvider(creds, opts);
    const out = await p.fetchAttachments("m1");
    expect(out).toEqual([{ filename: "doc.pdf", contentType: "application/pdf", content: Buffer.from("PDF") }]);
  });
});

describe("GraphMailProvider.createDraft", () => {
  it("POST /me/messages col message JSON e ritorna il draftId", async () => {
    fetchMock.mockResolvedValueOnce(res({ id: "d1" }, { status: 201 }));
    const p = new GraphMailProvider(creds, opts);
    const out = await p.createDraft({ to: "a@b.it", subject: "S", text: "T", attachments: [] });
    expect(out).toEqual({ draftId: "d1" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/me/messages");
    expect(init.method).toBe("POST");
    const sent = JSON.parse(init.body as string);
    expect(sent.subject).toBe("S");
    expect(sent.body).toEqual({ contentType: "Text", content: "T" });
    expect(sent.toRecipients).toEqual([{ emailAddress: { address: "a@b.it" } }]);
  });
});

describe("GraphMailProvider.deleteDraft", () => {
  it("DELETE /me/messages/{id}", async () => {
    fetchMock.mockResolvedValueOnce(res(undefined, { status: 204, json: false }));
    const p = new GraphMailProvider(creds, opts);
    await p.deleteDraft("d1");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/me/messages/d1");
    expect(init.method).toBe("DELETE");
  });
});

describe("GraphMailProvider.addLabel", () => {
  it("mappa \\Seen su PATCH isRead:true", async () => {
    fetchMock.mockResolvedValueOnce(res(undefined, { status: 200, json: false }));
    const p = new GraphMailProvider(creds, opts);
    await p.addLabel("m1", "\\Seen");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/me/messages/m1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({ isRead: true });
  });

  it("label non \\Seen -> throw", async () => {
    const p = new GraphMailProvider(creds, opts);
    await expect(p.addLabel("m1", "\\Flagged")).rejects.toThrow();
  });
});

describe("buildGraphMessage", () => {
  it("multi-destinatario, HTML e allegato in base64", () => {
    const m = buildGraphMessage({
      to: "a@b.it, c@d.it",
      subject: "S",
      text: "T",
      html: "<p>H</p>",
      attachments: [{ filename: "f.pdf", content: Buffer.from("X"), contentType: "application/pdf" }],
    });
    expect(m.body).toEqual({ contentType: "HTML", content: "<p>H</p>" });
    expect(m.toRecipients).toEqual([{ emailAddress: { address: "a@b.it" } }, { emailAddress: { address: "c@d.it" } }]);
    expect(m.attachments[0]).toMatchObject({
      "@odata.type": "#microsoft.graph.fileAttachment",
      name: "f.pdf",
      contentBytes: Buffer.from("X").toString("base64"),
    });
  });
});
