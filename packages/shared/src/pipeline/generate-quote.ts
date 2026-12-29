import { eq } from "drizzle-orm";
import { emailRicevute, preventiviGenerati, righePreventivo, caselleEmail, type Db } from "../db/index.js";
import { putObject } from "../storage/store.js";
import { extractEmailData } from "../extraction/extract.js";
import { matchCatalog } from "../matching/match.js";
import type { MatchTarget, ProductMatch } from "../matching/types.js";
import { calculatePriceForProduct } from "../pricing/quote-engine.js";
import type { PriceBreakdown } from "../pricing/types.js";
import { evaluateEscalation } from "../escalation/evaluate-escalation.js";
import type { LineOutcome } from "../escalation/types.js";
import { generateDraftEmail } from "../draft/generate-draft.js";
import type { DraftLineInput } from "../draft/types.js";
import { generateQuotePdf } from "../pdf/generate-pdf.js";
import type { QuotePdfLine } from "../pdf/types.js";
import type { LlmConfig } from "../llm/types.js";
import type { MailProvider } from "../mail/types.js";
import type { EmailClass } from "../classifier/types.js";

export interface ProcessQuoteEmailInput {
  emailId: number;
  casellaId: number;
  mittente: string;
  oggetto?: string;
  corpo?: string;
  classe: EmailClass;
  classificationConfidence: number;
}

function targetFor(classe: EmailClass): MatchTarget {
  return classe === "preventivo_ricambio" ? "ricambio" : "macchina";
}

// Prima integrazione end-to-end (T4.3): estrazione (T2.3) -> matching (T3.2) -> prezzo
// (T3.3) -> escalation (T3.4) -> bozza (T4.1) -> PDF (T4.2) -> Drafts reali. Genera SEMPRE
// una bozza, anche in escalation (righe irrisolte come "da verificare") — decisione presa
// con l'utente in apertura task: l'operatore parte da un testo quasi pronto, mai da zero.
export async function processQuoteEmail(
  db: Db,
  llmConfig: LlmConfig,
  provider: MailProvider,
  input: ProcessQuoteEmailInput,
): Promise<void> {
  const extracted = await extractEmailData(llmConfig, { subject: input.oggetto, body: input.corpo });
  const target = targetFor(input.classe);

  const righeOutcome: LineOutcome[] = [];
  const draftRighe: DraftLineInput[] = [];
  const pdfRighe: QuotePdfLine[] = [];
  const righeInsert: (typeof righePreventivo.$inferInsert)[] = [];

  for (const linea of extracted.prodotti) {
    const matches = await matchCatalog(db, linea, target);
    const match: ProductMatch | undefined = matches[0];
    const prezzo: PriceBreakdown | undefined = match
      ? await calculatePriceForProduct(db, { prodottoId: match.prodotto.id, quantita: linea.quantita })
      : undefined;
    const prodotto = match?.prodotto;
    const nomeProdotto = prodotto
      ? [prodotto.marca, prodotto.modello].filter(Boolean).join(" ").trim()
        || prodotto.descrizione?.trim()
        || prodotto.codice
      : linea.descrizioneLibera;
    const codiceRisolto = prodotto?.codice === nomeProdotto ? undefined : prodotto?.codice;
    const descrizione = codiceRisolto ? `${nomeProdotto} (${codiceRisolto})` : nomeProdotto;

    righeOutcome.push({ descrizioneLibera: linea.descrizioneLibera, match, prezzo });
    righeInsert.push({
      preventivoId: 0, // valorizzato dopo l'insert del preventivo
      prodottoId: match?.prodotto.id ?? null,
      descrizione,
      quantita: String(linea.quantita),
      prezzoUnitario: prezzo ? String(prezzo.prezzoUnitarioNetto) : null,
      scontoPercentuale: prezzo ? String(prezzo.scontoApplicato) : "0",
      imponibile: prezzo ? String(prezzo.imponibile) : null,
      daVerificare: !match || !prezzo,
      motivoVerifica: !match || !prezzo ? "Prodotto non identificato" : null,
    });

    const motivoChiarimento =
      !match || !prezzo ? `Prodotto non identificato: ${linea.descrizioneLibera}` : undefined;

    draftRighe.push({
      descrizioneLibera: nomeProdotto,
      quantita: linea.quantita,
      codiceRisolto,
      prezzo,
      motivoChiarimento,
    });
    pdfRighe.push({
      descrizione,
      quantita: linea.quantita,
      prezzo,
    });
  }

  const escalation = evaluateEscalation({
    classe: input.classe,
    classificationConfidence: input.classificationConfidence,
    righe: righeOutcome,
  });

  const draft = await generateDraftEmail(llmConfig, {
    clienteNome: extracted.clienteNome,
    urgente: extracted.urgente,
    righe: draftRighe,
  });

  const [preventivo] = await db
    .insert(preventiviGenerati)
    .values({ emailId: input.emailId, stato: "bozza" })
    .returning({ id: preventiviGenerati.id });

  // Persiste le righe (T5.3): l'operatore potrà modificarle per riga con ricalcolo T3.3.
  await db
    .insert(righePreventivo)
    .values(righeInsert.map((r) => ({ ...r, preventivoId: preventivo.id })));

  const numeroPreventivo = `${new Date().getFullYear()}-${String(preventivo.id).padStart(3, "0")}`;
  const totale = draftRighe.reduce((sum, r) => sum + (r.prezzo?.totale ?? 0), 0);

  const pdfBuffer = await generateQuotePdf({
    numeroPreventivo,
    data: new Date().toLocaleDateString("it-IT"),
    clienteNome: extracted.clienteNome,
    righe: pdfRighe,
    validitaGiorni: 30,
  });

  const pdfFilename = `${numeroPreventivo}.pdf`;
  // Content store S3/MinIO: la colonna pdf_path ora contiene la chiave dell'oggetto, non un path su disco.
  const pdfPath = await putObject(`preventivi/${input.casellaId}/${pdfFilename}`, pdfBuffer, "application/pdf");

  await db
    .update(preventiviGenerati)
    // corpoRisposta = prosa LLM (intro+chiusura, senza prezzi): è il corpo editabile dal dettaglio.
    // La tabella prezzi viene riappesa dal DB in composizione (regola d'oro 1). Chiude il debito T5.3.
    .set({ totale: totale.toFixed(2), pdfPath, corpoRisposta: draft.prosa })
    .where(eq(preventiviGenerati.id, preventivo.id));

  const { draftId } = await provider.createDraft({
    to: input.mittente,
    subject: draft.oggetto,
    text: draft.corpo,
    attachments: [{ filename: pdfFilename, content: pdfBuffer, contentType: "application/pdf" }],
  });

  // Salva il riferimento della bozza per poterla sostituire/rimuovere da T5.3.
  const [casella] = await db
    .select({ cartellaDrafts: caselleEmail.cartellaDrafts })
    .from(caselleEmail)
    .where(eq(caselleEmail.id, input.casellaId))
    .limit(1);
  await db
    .update(preventiviGenerati)
    .set({ draftUid: draftId, draftFolder: casella?.cartellaDrafts ?? null })
    .where(eq(preventiviGenerati.id, preventivo.id));

  await db
    .update(emailRicevute)
    .set({ stato: escalation.escalation ? "escalation" : "elaborato" })
    .where(eq(emailRicevute.id, input.emailId));
}
