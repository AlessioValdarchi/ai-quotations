import { eq } from "drizzle-orm";
import type { Db } from "@ai-quotations/shared/db";
import { emailRicevute, preventiviGenerati, righePreventivo } from "@ai-quotations/shared/db";
import { generateQuotePdf } from "@ai-quotations/shared/pdf";
import type { QuotePdfLine } from "@ai-quotations/shared/pdf";

// Riga come letta dal DB (numeric drizzle = stringa).
export interface RigaInput {
  prodottoId: number | null;
  descrizione: string | null;
  quantita: string;
  prezzoUnitario: string | null;
  scontoPercentuale: string;
  imponibile: string | null;
}

export interface PreventivoMeta {
  id: number;
  createdAt: Date;
  totale: string | null;
  mittente: string;
}

export interface QuoteEmailContent {
  to: string;
  subject: string;
  text: string;
  pdfLines: QuotePdfLine[];
  pdfFilename: string;
  numeroPreventivo: string;
}

export interface ComposedQuoteEmail extends QuoteEmailContent {
  pdfBuffer: Buffer;
  casellaId: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// Composizione deterministica (nessun LLM): subject/corpo/righe PDF derivano SOLO dai valori in DB
// (regola d'oro 1). Una riga senza importo resta "da verificare", mai un numero inventato.
// Condivisa da rigenerazione bozza (T5.3) e invio (T5.6) per non far divergere i due testi.
export function buildQuoteEmail(meta: PreventivoMeta, righe: RigaInput[]): QuoteEmailContent {
  const numeroPreventivo = `${new Date(meta.createdAt).getFullYear()}-${String(meta.id).padStart(3, "0")}`;

  const pdfLines: QuotePdfLine[] = righe.map((r) => {
    const imp = r.imponibile != null ? Number(r.imponibile) : undefined;
    const netto = r.prezzoUnitario != null ? Number(r.prezzoUnitario) : undefined;
    return {
      descrizione: r.descrizione ?? `Prodotto #${r.prodottoId}`,
      quantita: Number(r.quantita),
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

  const righeText = righe
    .map((r) => `- ${r.descrizione} x${r.quantita}: ${r.imponibile != null ? `€ ${r.imponibile}` : "da verificare"}`)
    .join("\n");
  const text = `Gentile cliente,\n\nin allegato il preventivo aggiornato.\n\n${righeText}\n\nTotale: € ${meta.totale ?? "—"}\n\nCordiali saluti.`;

  return {
    to: meta.mittente,
    subject: `Preventivo ${numeroPreventivo}`,
    text,
    pdfLines,
    pdfFilename: `${numeroPreventivo}.pdf`,
    numeroPreventivo,
  };
}

// Compone l'email completa (contenuto + PDF renderizzato) dai dati in DB. Usata da invio e
// rigenerazione bozza. NON scrive nulla su disco/DB — restituisce solo i materiali dell'email.
export async function composeQuoteEmail(db: Db, preventivoId: number): Promise<ComposedQuoteEmail> {
  const [p] = await db
    .select({
      id: preventiviGenerati.id,
      totale: preventiviGenerati.totale,
      casellaId: emailRicevute.casellaId,
      mittente: emailRicevute.mittente,
      createdAt: preventiviGenerati.createdAt,
    })
    .from(preventiviGenerati)
    .innerJoin(emailRicevute, eq(preventiviGenerati.emailId, emailRicevute.id))
    .where(eq(preventiviGenerati.id, preventivoId))
    .limit(1);
  if (!p) throw new Error("Preventivo inesistente");

  const righe = await db
    .select()
    .from(righePreventivo)
    .where(eq(righePreventivo.preventivoId, preventivoId))
    .orderBy(righePreventivo.id);

  const content = buildQuoteEmail(
    { id: p.id, createdAt: p.createdAt, totale: p.totale, mittente: p.mittente },
    righe,
  );

  const pdfBuffer = await generateQuotePdf({
    numeroPreventivo: content.numeroPreventivo,
    data: new Date().toLocaleDateString("it-IT"),
    righe: content.pdfLines,
    validitaGiorni: 30,
  });

  return { ...content, pdfBuffer, casellaId: p.casellaId };
}
