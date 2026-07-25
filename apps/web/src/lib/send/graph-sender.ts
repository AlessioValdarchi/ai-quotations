import { getGraphAccessToken, graphFetch, buildGraphMessage, type GraphCredentials } from "@ai-quotations/shared/mail";
import type { MailSender, OutgoingEmail } from "./types";

// Invio via Microsoft Graph. Due chiamate: crea il messaggio (bozza) per ottenere l'internetMessageId
// reale, poi lo invia per id. Graph salva da solo in Posta inviata -> niente APPEND (a differenza di
// SMTP, T5.6). `POST /me/sendMail` ritornerebbe 202 senza body: nessun message-id per audit/idempotenza,
// per questo passiamo dalla bozza (che l'internetMessageId ce l'ha).
export class GraphMailSender implements MailSender {
  constructor(private readonly creds: GraphCredentials) {}

  async send(msg: OutgoingEmail): Promise<{ messageId: string }> {
    const token = await getGraphAccessToken(this.creds);
    // Niente `from`: come GraphMailProvider/GmailMailSender, il mittente è l'account autenticato.
    const created = await graphFetch<{ id: string; internetMessageId?: string }>(
      token,
      "POST",
      "/me/messages",
      buildGraphMessage({ to: msg.to, subject: msg.subject, text: msg.text, attachments: msg.attachments }),
    );
    await graphFetch<void>(token, "POST", `/me/messages/${created.id}/send`);
    return { messageId: created.internetMessageId ?? created.id };
  }
}
