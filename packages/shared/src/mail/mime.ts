import nodemailer from "nodemailer";
import type { DraftInput } from "./types.js";

// Compone il MIME (multipart, UTF-8, oggetto RFC2047, allegati) con nodemailer usando
// SOLO "streamTransport" locale — nessun transport SMTP reale, nessun invio (regola
// d'oro 2). `from` è opzionale: gli adapter con account-level sender (es. IMAP, dove
// il mittente è l'utenza della casella) lo passano; Gmail lo lascia gestire dall'API.
export async function buildMimeMessage(input: DraftInput, from?: string): Promise<Buffer> {
  const transport = nodemailer.createTransport({ streamTransport: true, buffer: true });
  const info = await transport.sendMail({
    from,
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html,
    attachments: input.attachments.map((a) => ({
      filename: a.filename,
      content: a.content,
      contentType: a.contentType,
    })),
  });
  return info.message as Buffer;
}
