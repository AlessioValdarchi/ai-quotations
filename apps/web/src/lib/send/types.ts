// Invio email — vive SOLO in apps/web (regola d'oro 2: il worker non deve poter importare l'invio).
// L'interfaccia disaccoppia la logica di invio dal transport concreto: oggi SMTP, in T1.2/T1.3
// si innestano Gmail API (gmail.send) e Microsoft Graph (Mail.Send) senza toccare l'orchestratore.

export interface OutgoingAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

export interface OutgoingEmail {
  from: string;
  to: string;
  subject: string;
  text: string;
  attachments: OutgoingAttachment[];
}

export interface MailSender {
  send(msg: OutgoingEmail): Promise<{ messageId: string }>;
}
