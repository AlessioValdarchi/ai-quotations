import { describe, it, expect, beforeAll } from "vitest";
import { decryptCredential } from "../crypto/credentials.js";
import {
  CasellaCreateSchema,
  CasellaUpdateSchema,
  buildCasellaInsertValues,
  buildCasellaUpdateValues,
  toCasellaAdminView,
} from "./service.js";

beforeAll(() => {
  process.env.CREDENTIALS_ENCRYPTION_KEY ??= Buffer.alloc(32, 9).toString("base64");
});

const validCreate = {
  nome: "Preventivi",
  provider: "imap" as const,
  indirizzo: "preventivi@x.it",
  host: "imap.x.it",
  port: 993,
  credenzialeLettura: "imap-pw",
};

const validCreateGmail = {
  nome: "Preventivi Gmail",
  provider: "gmail" as const,
  indirizzo: "x@gmail.com",
  oauthClientId: "id",
  oauthClientSecret: "sec",
  oauthRefreshToken: "rt",
};

const validCreateGraph = {
  nome: "Preventivi Outlook",
  provider: "microsoft" as const,
  indirizzo: "x@outlook.com",
  oauthClientId: "id",
  oauthClientSecret: "sec",
  oauthRefreshToken: "rt",
  oauthTenantId: "consumers",
};

describe("CasellaCreateSchema", () => {
  it("requires a read credential on create", () => {
    expect(() => CasellaCreateSchema.parse({ ...validCreate, credenzialeLettura: "" })).toThrow();
    expect(() => CasellaCreateSchema.parse({ nome: "x", provider: "imap", indirizzo: "a@b.it" })).toThrow();
  });

  it("requires OAuth fields (not credenzialeLettura) when provider is gmail", () => {
    expect(() => CasellaCreateSchema.parse({ nome: "x", provider: "gmail", indirizzo: "a@b.it" })).toThrow();
    expect(() => CasellaCreateSchema.parse(validCreateGmail)).not.toThrow();
  });

  it("requires OAuth fields incluso tenantId quando provider è microsoft", () => {
    expect(() => CasellaCreateSchema.parse({ nome: "x", provider: "microsoft", indirizzo: "a@b.it" })).toThrow();
    // manca tenantId -> rifiutato
    const { oauthTenantId: _omit, ...senzaTenant } = validCreateGraph;
    expect(() => CasellaCreateSchema.parse(senzaTenant)).toThrow();
    expect(() => CasellaCreateSchema.parse(validCreateGraph)).not.toThrow();
  });

  it("applies defaults (cartella, lookback, secure, attiva)", () => {
    const p = CasellaCreateSchema.parse(validCreate);
    expect(p.cartella).toBe("INBOX");
    expect(p.cartellaInviati).toBe("Sent");
    expect(p.lookbackDays).toBe(2);
    expect(p.secure).toBe(true);
    expect(p.attiva).toBe(true);
  });
});

describe("buildCasellaInsertValues (encrypt on create)", () => {
  it("encrypts the read credential (v1, decryptable, no plaintext)", () => {
    const v = buildCasellaInsertValues(CasellaCreateSchema.parse(validCreate));
    expect(v.credenzialiCifrate.startsWith("v1:")).toBe(true);
    expect(v.credenzialiCifrate).not.toContain("imap-pw");
    expect(decryptCredential(v.credenzialiCifrate)).toBe("imap-pw");
  });

  it("leaves send credential null when absent, encrypts it when present", () => {
    const without = buildCasellaInsertValues(CasellaCreateSchema.parse(validCreate));
    expect(without.credenzialiInvioCifrate).toBeNull();

    const withSend = buildCasellaInsertValues(
      CasellaCreateSchema.parse({ ...validCreate, credenzialeInvio: "smtp-pw" }),
    );
    expect(decryptCredential(withSend.credenzialiInvioCifrate!)).toBe("smtp-pw");
  });

  it("provider gmail: serializza clientId/secret/refreshToken in JSON cifrato", async () => {
    const row = buildCasellaInsertValues(CasellaCreateSchema.parse(validCreateGmail));
    const decrypted = decryptCredential(row.credenzialiCifrate);
    expect(JSON.parse(decrypted)).toEqual({ clientId: "id", clientSecret: "sec", refreshToken: "rt" });
  });

  it("provider microsoft: serializza clientId/secret/refreshToken/tenantId in JSON cifrato", async () => {
    const row = buildCasellaInsertValues(CasellaCreateSchema.parse(validCreateGraph));
    const decrypted = decryptCredential(row.credenzialiCifrate);
    expect(JSON.parse(decrypted)).toEqual({ clientId: "id", clientSecret: "sec", refreshToken: "rt", tenantId: "consumers" });
  });
});

describe("buildCasellaUpdateValues (keep-existing on empty credential)", () => {
  it("omits credential columns entirely when not provided (keeps existing)", () => {
    const v = buildCasellaUpdateValues(CasellaUpdateSchema.parse({ nome: "Nuovo nome" }));
    expect(v).not.toHaveProperty("credenzialiCifrate");
    expect(v).not.toHaveProperty("credenzialiInvioCifrate");
    expect(v.nome).toBe("Nuovo nome");
  });

  it("omits credential column when provided as empty string", () => {
    const v = buildCasellaUpdateValues(CasellaUpdateSchema.parse({ credenzialeLettura: "" }));
    expect(v).not.toHaveProperty("credenzialiCifrate");
  });

  it("re-encrypts the credential when a new one is provided", () => {
    const v = buildCasellaUpdateValues(CasellaUpdateSchema.parse({ credenzialeLettura: "new-pw" }));
    expect(decryptCredential(v.credenzialiCifrate as string)).toBe("new-pw");
  });

  it("provider gmail: keeps existing credential when oauthRefreshToken is empty", () => {
    const v = buildCasellaUpdateValues(CasellaUpdateSchema.parse({ provider: "gmail", nome: "Nuovo nome" }));
    expect(v).not.toHaveProperty("credenzialiCifrate");
  });

  it("provider gmail: re-serializes and re-encrypts when new OAuth fields are provided", () => {
    const v = buildCasellaUpdateValues(
      CasellaUpdateSchema.parse({
        provider: "gmail",
        oauthClientId: "id2",
        oauthClientSecret: "sec2",
        oauthRefreshToken: "rt2",
      }),
    );
    expect(JSON.parse(decryptCredential(v.credenzialiCifrate as string))).toEqual({
      clientId: "id2",
      clientSecret: "sec2",
      refreshToken: "rt2",
    });
  });

  it("rejects a provider change (imap->gmail) with no fresh credentials", () => {
    expect(() =>
      buildCasellaUpdateValues(CasellaUpdateSchema.parse({ provider: "gmail" }), "imap"),
    ).toThrow(/reinserire le credenziali/i);
  });

  it("rejects the reverse provider change (gmail->imap) with no fresh password", () => {
    expect(() =>
      buildCasellaUpdateValues(CasellaUpdateSchema.parse({ provider: "imap" }), "gmail"),
    ).toThrow(/reinserire le credenziali/i);
  });

  it("provider change imap->gmail WITH oauth fields encrypts the new gmail JSON credential", () => {
    const v = buildCasellaUpdateValues(
      CasellaUpdateSchema.parse({
        provider: "gmail",
        oauthClientId: "id",
        oauthClientSecret: "sec",
        oauthRefreshToken: "rt",
      }),
      "imap",
    );
    expect(JSON.parse(decryptCredential(v.credenzialiCifrate as string))).toEqual({
      clientId: "id",
      clientSecret: "sec",
      refreshToken: "rt",
    });
  });

  it("allows a same-provider update with no fresh credentials (no false positive)", () => {
    const v = buildCasellaUpdateValues(CasellaUpdateSchema.parse({ provider: "imap", nome: "x" }), "imap");
    expect(v).not.toHaveProperty("credenzialiCifrate");
    expect(v.nome).toBe("x");
  });

  it("rejects a gmail update with oauthRefreshToken but no oauthClientId (incomplete JSON, does not persist)", () => {
    expect(() =>
      buildCasellaUpdateValues(
        CasellaUpdateSchema.parse({ provider: "gmail", oauthRefreshToken: "rt" }),
      ),
    ).toThrow();
  });

  it("provider microsoft: re-serializes and re-encrypts (incluso tenantId) quando arrivano nuovi campi OAuth", () => {
    const v = buildCasellaUpdateValues(
      CasellaUpdateSchema.parse({
        provider: "microsoft",
        oauthClientId: "id2",
        oauthClientSecret: "sec2",
        oauthRefreshToken: "rt2",
        oauthTenantId: "tenant-2",
      }),
    );
    expect(JSON.parse(decryptCredential(v.credenzialiCifrate as string))).toEqual({
      clientId: "id2",
      clientSecret: "sec2",
      refreshToken: "rt2",
      tenantId: "tenant-2",
    });
  });

  it("rejects a microsoft update with oauthRefreshToken but no tenantId (incomplete JSON, does not persist)", () => {
    expect(() =>
      buildCasellaUpdateValues(
        CasellaUpdateSchema.parse({ provider: "microsoft", oauthClientId: "i", oauthClientSecret: "s", oauthRefreshToken: "rt" }),
      ),
    ).toThrow();
  });
});

describe("toCasellaAdminView (never leaks credentials)", () => {
  const baseRow = {
    id: 1, nome: "C", provider: "imap", indirizzo: "a@b.it",
    host: "h", port: 993, secure: true,
    credenzialiCifrate: "v1:aa:bb:cc", cartella: "INBOX",
    cartellaDrafts: "Drafts", cartellaInviati: "Sent",
    smtpHost: null, smtpPort: null, smtpSecure: true, smtpUser: null,
    credenzialiInvioCifrate: null as string | null,
    lookbackDays: 2, whitelistMittenti: [], attiva: true,
    ultimoErrore: null as string | null, ultimoPollAt: null as Date | null,
    createdAt: new Date(),
  };

  it("strips both encrypted credential fields", () => {
    const view = toCasellaAdminView(baseRow) as Record<string, unknown>;
    expect(view).not.toHaveProperty("credenzialiCifrate");
    expect(view).not.toHaveProperty("credenzialiInvioCifrate");
  });

  it("exposes haCredenzialiInvio without the value", () => {
    expect(toCasellaAdminView(baseRow).haCredenzialiInvio).toBe(false);
    expect(toCasellaAdminView({ ...baseRow, credenzialiInvioCifrate: "v1:x:y:z" }).haCredenzialiInvio).toBe(true);
  });

  it("derives stato: attiva / sospesa (attiva=false) / errore, sospesa wins over errore", () => {
    expect(toCasellaAdminView(baseRow).stato).toBe("attiva");
    expect(toCasellaAdminView({ ...baseRow, ultimoErrore: "auth failed" }).stato).toBe("errore");
    expect(toCasellaAdminView({ ...baseRow, attiva: false }).stato).toBe("sospesa");
    expect(toCasellaAdminView({ ...baseRow, attiva: false, ultimoErrore: "x" }).stato).toBe("sospesa");
  });
});
