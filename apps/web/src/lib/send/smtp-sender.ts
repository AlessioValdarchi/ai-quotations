import nodemailer from "nodemailer";
import { ImapFlow } from "imapflow";
import type { MailSender, OutgoingEmail } from "./types";

export interface SmtpSenderConfig {
  // Transport SMTP di invio (credenziali di invio decifrate).
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  // Accesso IMAP per l'APPEND nella cartella Posta inviata (credenziali di lettura decifrate).
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  imapUser: string;
  imapPass: string;
  cartellaInviati: string;
}

// Invio via SMTP reale + APPEND del messaggio nella cartella Posta inviata (regola d'oro 2).
// Il MIME viene composto UNA volta (streamTransport, stesso pattern della bozza T4.3) così i byte
// inviati e quelli appesi in "inviati" sono identici e condividono lo stesso Message-ID.
export function createSmtpSender(cfg: SmtpSenderConfig): MailSender {
  return {
    async send(msg: OutgoingEmail): Promise<{ messageId: string }> {
      // 1. Compone il MIME in memoria (nessun invio: streamTransport locale).
      const composer = nodemailer.createTransport({
        streamTransport: true,
        buffer: true,
        newline: "unix",
      });
      const built = await composer.sendMail({
        from: msg.from,
        to: msg.to,
        subject: msg.subject,
        text: msg.text,
        attachments: msg.attachments,
      });
      const raw = built.message as Buffer;
      const messageId = built.messageId;

      // 2. Invio reale del raw via SMTP (l'unico punto che spedisce davvero).
      const smtp = nodemailer.createTransport({
        host: cfg.host,
        port: cfg.port,
        secure: cfg.secure,
        auth: { user: cfg.user, pass: cfg.pass },
      });
      await smtp.sendMail({ envelope: { from: msg.from, to: msg.to }, raw });

      // 3. APPEND dello stesso MIME nella cartella inviati (best-effort: l'email è già partita,
      //    un fallimento qui non deve annullare/ritentare l'invio — regola d'oro 2, no doppio invio).
      const client = new ImapFlow({
        host: cfg.imapHost,
        port: cfg.imapPort,
        secure: cfg.imapSecure,
        auth: { user: cfg.imapUser, pass: cfg.imapPass },
        logger: false,
      });
      try {
        await client.connect();
        await client.append(cfg.cartellaInviati, raw, ["\\Seen"]);
      } catch (err) {
        console.error(`APPEND in "${cfg.cartellaInviati}" fallito (email già inviata):`, err);
      } finally {
        await client.logout().catch(() => {});
      }

      return { messageId };
    },
  };
}
