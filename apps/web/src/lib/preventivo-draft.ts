import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { eq } from "drizzle-orm";
import type { Db } from "@ai-quotations/shared/db";
import {
  caselleEmail,
  emailRicevute,
  preventiviGenerati,
  righePreventivo,
} from "@ai-quotations/shared/db";
import { decryptCredential } from "@ai-quotations/shared/crypto";
import { ImapMailProvider } from "@ai-quotations/shared/mail";
import { generateQuotePdf } from "@ai-quotations/shared/pdf";
import type { QuotePdfLine } from "@ai-quotations/shared/pdf";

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

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// Rigenera il PDF dalle righe correnti (prezzi dal DB, mai inventati) e — se esiste una bozza
// reale — la sostituisce nei Drafts. Testo bozza deterministico (nessun LLM in modifica).
export async function regenerateDraftFor(db: Db, preventivoId: number): Promise<void> {
  const [p] = await db
    .select({
      id: preventiviGenerati.id,
      totale: preventiviGenerati.totale,
      draftUid: preventiviGenerati.draftUid,
      draftFolder: preventiviGenerati.draftFolder,
      casellaId: emailRicevute.casellaId,
      mittente: emailRicevute.mittente,
      createdAt: preventiviGenerati.createdAt,
    })
    .from(preventiviGenerati)
    .innerJoin(emailRicevute, eq(preventiviGenerati.emailId, emailRicevute.id))
    .where(eq(preventiviGenerati.id, preventivoId))
    .limit(1);
  if (!p) return;

  const righe = await db
    .select()
    .from(righePreventivo)
    .where(eq(righePreventivo.preventivoId, preventivoId))
    .orderBy(righePreventivo.id);

  const numeroPreventivo = `${new Date(p.createdAt).getFullYear()}-${String(p.id).padStart(3, "0")}`;
  const pdfRighe: QuotePdfLine[] = righe.map((r) => {
    const imp = r.imponibile != null ? Number(r.imponibile) : undefined;
    const netto = r.prezzoUnitario != null ? Number(r.prezzoUnitario) : undefined;
    return {
      descrizione: r.descrizione ?? `Prodotto #${r.prodottoId}`,
      quantita: Number(r.quantita),
      // PriceBreakdown ricostruito dai valori già in DB (riflette anche lo sconto manuale).
      prezzo:
        imp != null && netto != null
          ? {
              prodottoId: r.prodottoId ?? 0,
              quantita: Number(r.quantita),
              prezzoListinoUnitario: netto,
              scontoClienteRichiesto: Number(r.scontoPercentuale),
              scontoApplicato: Number(r.scontoPercentuale),
              prezzoUnitarioNetto: netto,
              imponibile: imp,
              iva: round2(imp * 0.22),
              totale: round2(imp * 1.22),
            }
          : undefined,
    };
  });

  const pdfBuffer = await generateQuotePdf({
    numeroPreventivo,
    data: new Date().toLocaleDateString("it-IT"),
    righe: pdfRighe,
    validitaGiorni: 30,
  });

  const pdfDir = path.join(ATTACHMENTS_DIR, "preventivi", String(p.casellaId));
  await mkdir(pdfDir, { recursive: true });
  const pdfFilename = `${numeroPreventivo}.pdf`;
  const pdfPath = path.join(pdfDir, pdfFilename);
  await writeFile(pdfPath, pdfBuffer);
  await db.update(preventiviGenerati).set({ pdfPath }).where(eq(preventiviGenerati.id, preventivoId));

  // Sostituisce la bozza solo se ne esiste già una reale (evita di crearne su dati seed).
  if (!p.draftUid) return;
  const provider = await providerFor(db, p.casellaId);
  if (!provider) return;

  const righeText = righe
    .map((r) => `- ${r.descrizione} x${r.quantita}: ${r.imponibile != null ? `€ ${r.imponibile}` : "da verificare"}`)
    .join("\n");
  const body = `Gentile cliente,\n\nin allegato il preventivo aggiornato.\n\n${righeText}\n\nTotale: € ${p.totale ?? "—"}\n\nCordiali saluti.`;

  try {
    await provider.deleteDraft(p.draftUid);
  } catch {
    // la vecchia bozza potrebbe non esserci più
  }
  const { draftId } = await provider.createDraft({
    to: p.mittente,
    subject: `Preventivo ${numeroPreventivo}`,
    text: body,
    attachments: [{ filename: pdfFilename, content: pdfBuffer, contentType: "application/pdf" }],
  });
  await db
    .update(preventiviGenerati)
    .set({ draftUid: draftId, draftFolder: p.draftFolder })
    .where(eq(preventiviGenerati.id, preventivoId));
}
