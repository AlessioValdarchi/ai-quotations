import { describe, it, expect, vi } from "vitest";
import type { OutgoingEmail } from "./types";

const send = vi.fn();
vi.mock("@ai-quotations/shared/mail", () => ({
  gmailClientFor: () => ({ users: { messages: { send } } }),
  parseGmailCredentials: (j: string) => JSON.parse(j),
  buildMimeMessage: async () => Buffer.from("MIME"),
}));

const { GmailMailSender } = await import("./gmail-sender.js");

const msg: OutgoingEmail = {
  from: "noi@x.it",
  to: "a@b.it",
  subject: "S",
  text: "T",
  attachments: [],
};

describe("GmailMailSender.send", () => {
  it("invia via messages.send con MIME raw e ritorna il message-id", async () => {
    send.mockResolvedValue({ data: { id: "g1" } });
    const sender = new GmailMailSender({ clientId: "id", clientSecret: "sec", refreshToken: "rt" });
    const res = await sender.send(msg);

    expect(send).toHaveBeenCalledWith({
      userId: "me",
      requestBody: { raw: Buffer.from("MIME").toString("base64url") },
    });
    expect(res.messageId).toBe("g1");
  });
});
