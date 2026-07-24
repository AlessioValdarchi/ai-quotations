import { eq } from "drizzle-orm";
import type { Db } from "@ai-quotations/shared/db";
import { preventiviGenerati, emailRicevute, caselleEmail } from "@ai-quotations/shared/db";
import { decryptCredential } from "@ai-quotations/shared/crypto";
import type { MailSender } from "./types";
import { createSmtpSender } from "./smtp-sender";

// Costruisce il MailSender SMTP per la casella del preventivo, decifrando le credenziali di invio
// (SMTP) e di lettura (IMAP, per l'APPEND in inviati). Fallisce in modo esplicito se la casella non
// è IMAP/SMTP o mancano i parametri di invio — richiamato PRIMA del claim (send-quote.ts).
export async function buildSmtpSenderForPreventivo(db: Db, preventivoId: number): Promise<MailSender> {
  const [c] = await db
    .select({
      provider: caselleEmail.provider,
      indirizzo: caselleEmail.indirizzo,
      host: caselleEmail.host,
      port: caselleEmail.port,
      secure: caselleEmail.secure,
      credenzialiCifrate: caselleEmail.credenzialiCifrate,
      smtpHost: caselleEmail.smtpHost,
      smtpPort: caselleEmail.smtpPort,
      smtpSecure: caselleEmail.smtpSecure,
      smtpUser: caselleEmail.smtpUser,
      credenzialiInvioCifrate: caselleEmail.credenzialiInvioCifrate,
      cartellaInviati: caselleEmail.cartellaInviati,
    })
    .from(preventiviGenerati)
    .innerJoin(emailRicevute, eq(preventiviGenerati.emailId, emailRicevute.id))
    .innerJoin(caselleEmail, eq(emailRicevute.casellaId, caselleEmail.id))
    .where(eq(preventiviGenerati.id, preventivoId))
    .limit(1);

  if (!c) throw new Error("Preventivo o casella non trovati");
  if (c.provider !== "imap") {
    throw new Error(`Invio per provider '${c.provider}' non ancora supportato (SMTP only in T5.6)`);
  }
  if (!c.smtpHost || !c.smtpPort || !c.smtpUser || !c.credenzialiInvioCifrate) {
    throw new Error("Parametri SMTP mancanti sulla casella: configurali nel pannello admin");
  }
  if (!c.host || !c.port) {
    throw new Error("Parametri IMAP mancanti sulla casella (necessari per l'archiviazione in inviati)");
  }

  return createSmtpSender({
    host: c.smtpHost,
    port: c.smtpPort,
    secure: c.smtpSecure,
    user: c.smtpUser,
    pass: decryptCredential(c.credenzialiInvioCifrate),
    imapHost: c.host,
    imapPort: c.port,
    imapSecure: c.secure,
    imapUser: c.indirizzo,
    imapPass: decryptCredential(c.credenzialiCifrate),
    cartellaInviati: c.cartellaInviati,
  });
}
