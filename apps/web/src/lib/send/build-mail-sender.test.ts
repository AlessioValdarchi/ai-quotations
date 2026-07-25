import { describe, it, expect, vi } from "vitest";

vi.mock("./smtp-sender.js", () => ({ createSmtpSender: vi.fn(() => ({ __smtp: true })) }));
vi.mock("./gmail-sender.js", () => ({ GmailMailSender: vi.fn(() => ({ __gmail: true })) }));
vi.mock("./graph-sender.js", () => ({ GraphMailSender: vi.fn(() => ({ __graph: true })) }));
vi.mock("@ai-quotations/shared/mail", () => ({
  parseGmailCredentials: (j: string) => JSON.parse(j),
  parseGraphCredentials: (j: string) => JSON.parse(j),
}));
vi.mock("@ai-quotations/shared/crypto", () => ({ decryptCredential: (v: string) => v.replace(/^enc:/, "") }));

const { buildMailSenderForPreventivo } = await import("./build-mail-sender.js");

// Chain drizzle minimale: select({...}).from().innerJoin().innerJoin().where().limit() -> [row]
// (stessa forma esatta di build-smtp-sender.ts, che questo builder generalizza).
function dbForCasella(row: Record<string, unknown>) {
  const chain = {
    from: () => chain,
    innerJoin: () => chain,
    where: () => chain,
    limit: async () => [row],
  } as never;
  return { select: () => chain } as never;
}

const gmailRow = {
  provider: "gmail",
  indirizzo: "noi@gmail.com",
  host: null,
  port: null,
  secure: true,
  credenzialiCifrate: 'enc:{"clientId":"i","clientSecret":"s","refreshToken":"r"}',
  smtpHost: null,
  smtpPort: null,
  smtpSecure: true,
  smtpUser: null,
  credenzialiInvioCifrate: null,
  cartellaInviati: "Sent",
};

const imapRow = {
  provider: "imap",
  indirizzo: "u@test.it",
  host: "imap.test.it",
  port: 993,
  secure: true,
  credenzialiCifrate: "enc:imap-pass",
  smtpHost: "smtp.test.it",
  smtpPort: 465,
  smtpSecure: true,
  smtpUser: "u@test.it",
  credenzialiInvioCifrate: "enc:smtp-pass",
  cartellaInviati: "Sent",
};

describe("buildMailSenderForPreventivo", () => {
  it("provider gmail -> GmailMailSender", async () => {
    const db = dbForCasella(gmailRow);
    const sender = await buildMailSenderForPreventivo(db, 1);
    expect(sender).toEqual({ __gmail: true });
  });

  it("provider imap -> SmtpMailSender (logica invariata, T5.6)", async () => {
    const db = dbForCasella(imapRow);
    const sender = await buildMailSenderForPreventivo(db, 1);
    expect(sender).toEqual({ __smtp: true });
  });

  it("provider microsoft -> GraphMailSender (T1.3)", async () => {
    const graphRow = {
      ...gmailRow,
      provider: "microsoft",
      credenzialiCifrate: 'enc:{"clientId":"i","clientSecret":"s","refreshToken":"r","tenantId":"consumers"}',
    };
    const db = dbForCasella(graphRow);
    const sender = await buildMailSenderForPreventivo(db, 1);
    expect(sender).toEqual({ __graph: true });
  });

  it("provider fuori enum -> fail-explicit, non ripiega su SMTP (allowlist)", async () => {
    const db = dbForCasella({ ...imapRow, provider: "pop3" as never });
    await expect(buildMailSenderForPreventivo(db, 1)).rejects.toThrow(/non supportato/i);
  });

  it("preventivo/casella inesistente -> errore esplicito", async () => {
    const chain = { from: () => chain, innerJoin: () => chain, where: () => chain, limit: async () => [] } as never;
    const db = { select: () => chain } as never;
    await expect(buildMailSenderForPreventivo(db, 1)).rejects.toThrow();
  });
});
