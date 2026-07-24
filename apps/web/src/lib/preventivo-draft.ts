import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { eq } from "drizzle-orm";
import type { Db } from "@ai-quotations/shared/db";
import {
  caselleEmail,
  emailRicevute,
  preventiviGenerati,
} from "@ai-quotations/shared/db";
import { decryptCredential } from "@ai-quotations/shared/crypto";
import { ImapMailProvider } from "@ai-quotations/shared/mail";
import { composeQuoteEmail } from "./compose-quote-email";

const ATTACHMENTS_DIR = process.env.ATTACHMENTS_DIR ?? "./data/attachments";

// Provider IMAP per una casella (credenziali decifrate in memoria). null se non-IMAP o
// parametri mancanti: in tal caso le operazioni sulla bozza sono no-op (regola d'oro 4).
async function providerFor(db: Db, casellaId: number): Promise<ImapMailProvider | null> {
  const [c] = await db.select().from(caselleEmail).where(eq(caselleEmail.id, casellaId)).limit(1);
  if (!c || c.provider !== "imap" || !c.host || !c.port) return null;
  return new ImapMailProvider({
    host: c.host,
    port: c.port,
    secure: c.secure,
    auth: { user: c.indirizzo, pass: decryptCredential(c.credenzialiCifrate) },
    cartella: c.cartella,
    cartellaDrafts: c.cartellaDrafts,
    lookbackDays: c.lookbackDays,
    whitelistMittenti: c.whitelistMittenti,
  });
}

// Rimuove la bozza dai Drafts della casella (T5.3 elimina, ui-spec §3.4). No-op se non c'è
// un riferimento bozza (es. dati seed) o se il provider non è disponibile. Best-effort.
export async function removeDraftFor(db: Db, preventivoId: number): Promise<void> {
  const [p] = await db
    .select({ draftUid: preventiviGenerati.draftUid, casellaId: emailRicevute.casellaId })
    .from(preventiviGenerati)
    .innerJoin(emailRicevute, eq(preventiviGenerati.emailId, emailRicevute.id))
    .where(eq(preventiviGenerati.id, preventivoId))
    .limit(1);
  if (!p?.draftUid) return;
  const provider = await providerFor(db, p.casellaId);
  if (!provider) return;
  try {
    await provider.deleteDraft(p.draftUid);
  } catch {
    // best effort: la bozza potrebbe essere già stata rimossa a mano
  }
  await db
    .update(preventiviGenerati)
    .set({ draftUid: null, draftFolder: null })
    .where(eq(preventiviGenerati.id, preventivoId));
}

// Rigenera il PDF dalle righe correnti (prezzi dal DB, mai inventati) e — se esiste una bozza
// reale — la sostituisce nei Drafts. Composizione deterministica condivisa con l'invio T5.6.
export async function regenerateDraftFor(db: Db, preventivoId: number): Promise<void> {
  const composed = await composeQuoteEmail(db, preventivoId);

  const pdfDir = path.join(ATTACHMENTS_DIR, "preventivi", String(composed.casellaId));
  await mkdir(pdfDir, { recursive: true });
  const pdfPath = path.join(pdfDir, composed.pdfFilename);
  await writeFile(pdfPath, composed.pdfBuffer);
  await db.update(preventiviGenerati).set({ pdfPath }).where(eq(preventiviGenerati.id, preventivoId));

  // Sostituisce la bozza solo se ne esiste già una reale (evita di crearne su dati seed).
  const [d] = await db
    .select({ draftUid: preventiviGenerati.draftUid, draftFolder: preventiviGenerati.draftFolder })
    .from(preventiviGenerati)
    .where(eq(preventiviGenerati.id, preventivoId))
    .limit(1);
  if (!d?.draftUid) return;
  const provider = await providerFor(db, composed.casellaId);
  if (!provider) return;

  try {
    await provider.deleteDraft(d.draftUid);
  } catch {
    // la vecchia bozza potrebbe non esserci più
  }
  const { draftId } = await provider.createDraft({
    to: composed.to,
    subject: composed.subject,
    text: composed.text,
    attachments: [{ filename: composed.pdfFilename, content: composed.pdfBuffer, contentType: "application/pdf" }],
  });
  await db
    .update(preventiviGenerati)
    .set({ draftUid: draftId, draftFolder: d.draftFolder })
    .where(eq(preventiviGenerati.id, preventivoId));
}
