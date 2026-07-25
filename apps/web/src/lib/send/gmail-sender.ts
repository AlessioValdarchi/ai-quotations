import { gmailClientFor, buildMimeMessage, type GmailCredentials } from "@ai-quotations/shared/mail";
import type { MailSender, OutgoingEmail } from "./types";

// Invio via Gmail API. Gmail salva da solo il messaggio in [Gmail]/Posta inviata:
// nessun APPEND esplicito (a differenza di SMTP, T5.6).
export class GmailMailSender implements MailSender {
  constructor(private readonly creds: GmailCredentials) {}

  async send(msg: OutgoingEmail): Promise<{ messageId: string }> {
    const gmail = gmailClientFor(this.creds);
    // Niente `from`: come in GmailMailProvider.createDraft, è l'API a impostarlo
    // sull'account autenticato (mime.ts, commento su buildMimeMessage).
    const mime = await buildMimeMessage({
      to: msg.to,
      subject: msg.subject,
      text: msg.text,
      attachments: msg.attachments,
    });
    const res = await gmail.users.messages.send({
      userId: "me",
      requestBody: { raw: mime.toString("base64url") },
    });
    return { messageId: res.data.id! };
  }
}
