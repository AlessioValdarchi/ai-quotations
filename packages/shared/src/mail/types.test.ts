import { describe, it, expect } from "vitest";
import {
  MailMessageSummarySchema,
  MailMessageSchema,
  MailAttachmentSchema,
  DraftInputSchema,
  MailProviderConfigSchema,
} from "./types.js";

describe("mail Zod schemas", () => {
  it("MailMessageSummarySchema validates a minimal summary", () => {
    const result = MailMessageSummarySchema.parse({
      id: "42",
      messageId: "<abc@example.com>",
      from: { address: "cliente@example.com" },
      subject: "Preventivo trattore",
      date: new Date("2026-07-20T10:00:00Z"),
    });
    expect(result.id).toBe("42");
    expect(result.from.address).toBe("cliente@example.com");
  });

  it("MailMessageSummarySchema rejects missing from.address", () => {
    expect(() =>
      MailMessageSummarySchema.parse({
        id: "42",
        messageId: "<abc@example.com>",
        from: {},
        date: new Date(),
      }),
    ).toThrow();
  });

  it("MailMessageSchema extends summary with text/html/attachments", () => {
    const result = MailMessageSchema.parse({
      id: "42",
      messageId: "<abc@example.com>",
      from: { address: "cliente@example.com" },
      date: new Date(),
      text: "Vorrei un preventivo",
      attachments: [{ contentType: "image/jpeg", size: 1024 }],
    });
    expect(result.attachments).toHaveLength(1);
    expect(result.to).toEqual([]);
  });

  it("MailAttachmentSchema requires a Buffer content", () => {
    const result = MailAttachmentSchema.parse({
      contentType: "image/jpeg",
      content: Buffer.from("fake-image-bytes"),
    });
    expect(Buffer.isBuffer(result.content)).toBe(true);
  });

  it("DraftInputSchema validates a draft payload", () => {
    const result = DraftInputSchema.parse({
      to: "cliente@example.com",
      subject: "RE: Preventivo",
      text: "In allegato il preventivo richiesto.",
    });
    expect(result.to).toBe("cliente@example.com");
  });

  it("MailProviderConfigSchema defaults cartella/lookbackDays/whitelist", () => {
    const result = MailProviderConfigSchema.parse({
      host: "imap.gmail.com",
      port: 993,
      secure: true,
      auth: { user: "u@example.com", pass: "secret" },
    });
    expect(result.cartella).toBe("INBOX");
    expect(result.lookbackDays).toBe(2);
    expect(result.whitelistMittenti).toEqual([]);
  });
});
