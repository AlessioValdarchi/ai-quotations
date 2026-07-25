import { describe, it, expect, vi } from "vitest";

const ImapCtor = vi.fn(() => ({ __imap: true }));
const GmailCtor = vi.fn(() => ({ __gmail: true }));
const GraphCtor = vi.fn(() => ({ __graph: true }));
vi.mock("./imap-adapter.js", () => ({ ImapMailProvider: ImapCtor }));
vi.mock("./gmail-adapter.js", () => ({ GmailMailProvider: GmailCtor }));
vi.mock("./graph-adapter.js", () => ({ GraphMailProvider: GraphCtor }));
vi.mock("../crypto/index.js", () => ({ decryptCredential: (v: string) => v.replace(/^enc:/, "") }));

const { createMailProvider } = await import("./create-provider.js");

const base = {
  id: 1, nome: "C", indirizzo: "x@y.it", host: "imap.y.it", port: 993, secure: true,
  cartella: "INBOX", cartellaDrafts: "Drafts", lookbackDays: 2, whitelistMittenti: [] as string[],
};

describe("createMailProvider", () => {
  it("provider imap -> ImapMailProvider", () => {
    const p = createMailProvider({ ...base, provider: "imap", credenzialiCifrate: "enc:pw" } as never);
    expect(ImapCtor).toHaveBeenCalled();
    expect(p).toEqual({ __imap: true });
  });

  it("provider gmail -> GmailMailProvider con credenziali decifrate+parse", () => {
    const json = 'enc:{"clientId":"id","clientSecret":"sec","refreshToken":"rt"}';
    const p = createMailProvider({ ...base, provider: "gmail", credenzialiCifrate: json } as never);
    expect(GmailCtor).toHaveBeenCalledWith(
      { clientId: "id", clientSecret: "sec", refreshToken: "rt" },
      expect.objectContaining({ lookbackDays: 2, whitelistMittenti: [] }),
    );
    expect(p).toEqual({ __gmail: true });
  });

  it("provider microsoft -> GraphMailProvider con credenziali decifrate+parse", () => {
    const json = 'enc:{"clientId":"id","clientSecret":"sec","refreshToken":"rt","tenantId":"consumers"}';
    const p = createMailProvider({ ...base, provider: "microsoft", credenzialiCifrate: json } as never);
    expect(GraphCtor).toHaveBeenCalledWith(
      { clientId: "id", clientSecret: "sec", refreshToken: "rt", tenantId: "consumers" },
      expect.objectContaining({ lookbackDays: 2, whitelistMittenti: [] }),
    );
    expect(p).toEqual({ __graph: true });
  });

  it("provider imap senza host -> lancia", () => {
    expect(() => createMailProvider({ ...base, provider: "imap", host: null, credenzialiCifrate: "enc:pw" } as never)).toThrow();
  });

  it("provider fuori enum -> lancia (exhaustiveness guard)", () => {
    expect(() => createMailProvider({ ...base, provider: "pop3" as never, credenzialiCifrate: "enc:pw" } as never)).toThrow();
  });
});
