import { eq } from "drizzle-orm";
import type { Db } from "@ai-quotations/shared/db";
import { preventiviGenerati, emailRicevute, caselleEmail } from "@ai-quotations/shared/db";
import { decryptCredential } from "@ai-quotations/shared/crypto";
import { parseGmailCredentials, parseGraphCredentials } from "@ai-quotations/shared/mail";
import type { MailSender } from "./types";
import { createSmtpSender } from "./smtp-sender";
import { GmailMailSender } from "./gmail-sender";
import { GraphMailSender } from "./graph-sender";

// Costruisce il MailSender della casella del preventivo, decifrando le credenziali giuste per
// il provider. Fallisce in modo esplicito se la casella non ha i parametri necessari — richiamato
// PRIMA del claim (send-quote.ts), così una casella mal configurata non flippa mai lo stato del
// preventivo. Sostituisce buildSmtpSenderForPreventivo (T5.6): stessa query, switch aggiunto su
// provider per Gmail (T1.2) e Microsoft (T1.3, non ancora supportato).
export async function buildMailSenderForPreventivo(db: Db, preventivoId: number): Promise<MailSender> {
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

  switch (c.provider) {
    case "gmail":
      return new GmailMailSender(parseGmailCredentials(decryptCredential(c.credenzialiCifrate)));

    case "microsoft":
      return new GraphMailSender(parseGraphCredentials(decryptCredential(c.credenzialiCifrate)));

    case "imap": {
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

    // Allowlist, non denylist: un 4° valore di provider aggiunto all'enum rompe la build qui
    // (never), invece di finire silenziosamente nel branch SMTP.
    default: {
      const _exhaustive: never = c.provider;
      throw new Error(`Provider non supportato per l'invio: ${String(_exhaustive)}`);
    }
  }
}
