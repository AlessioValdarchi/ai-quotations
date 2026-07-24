import { describe, it, expect, vi, beforeEach } from "vitest";
import type { OutgoingEmail } from "./types";

const composerSendMail = vi.fn();
const smtpSendMail = vi.fn();
const createTransport = vi.fn((opts: { streamTransport?: boolean }) =>
  opts.streamTransport ? { sendMail: composerSendMail } : { sendMail: smtpSendMail },
);

const connect = vi.fn();
const append = vi.fn();
const logout = vi.fn();
const ImapFlow = vi.fn(() => ({ connect, append, logout }));

vi.mock("nodemailer", () => ({ default: { createTransport } }));
vi.mock("imapflow", () => ({ ImapFlow }));

const { createSmtpSender } = await import("./smtp-sender");

const cfg = {
  host: "smtp.gmail.com", port: 465, secure: true, user: "u@test.it", pass: "smtp-pass",
  imapHost: "imap.gmail.com", imapPort: 993, imapSecure: true, imapUser: "u@test.it", imapPass: "imap-pass",
  cartellaInviati: "[Gmail]/Posta inviata",
};

const msg: OutgoingEmail = {
  from: "u@test.it",
  to: "cliente@example.it",
  subject: "Preventivo 2026-004",
  text: "corpo",
  attachments: [{ filename: "2026-004.pdf", content: Buffer.from("PDF"), contentType: "application/pdf" }],
};

describe("createSmtpSender", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    composerSendMail.mockResolvedValue({ message: Buffer.from("RAW-MIME"), messageId: "<abc@test.it>" });
    smtpSendMail.mockResolvedValue({ accepted: ["cliente@example.it"] });
    connect.mockResolvedValue(undefined);
    append.mockResolvedValue(undefined);
    logout.mockResolvedValue(undefined);
  });

  it("invia via SMTP il MIME composto e ritorna il message-id", async () => {
    const sender = createSmtpSender(cfg);
    const res = await sender.send(msg);

    expect(res.messageId).toBe("<abc@test.it>");
    // il transport SMTP reale riceve il raw MIME con envelope esplicito
    const smtpArg = smtpSendMail.mock.calls[0][0];
    expect(smtpArg.raw).toEqual(Buffer.from("RAW-MIME"));
    expect(smtpArg.envelope).toEqual({ from: "u@test.it", to: "cliente@example.it" });
  });

  it("appende lo stesso MIME nella cartella inviati della casella", async () => {
    const sender = createSmtpSender(cfg);
    await sender.send(msg);

    expect(append).toHaveBeenCalledWith("[Gmail]/Posta inviata", Buffer.from("RAW-MIME"), ["\\Seen"]);
  });

  it("NON fallisce l'invio se l'APPEND in inviati fallisce (email già partita)", async () => {
    append.mockRejectedValue(new Error("IMAP append rifiutato"));
    const sender = createSmtpSender(cfg);

    const res = await sender.send(msg);

    expect(res.messageId).toBe("<abc@test.it>");
    expect(smtpSendMail).toHaveBeenCalledTimes(1); // l'invio è avvenuto
  });
});
