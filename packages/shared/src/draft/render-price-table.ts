import type { DraftLineInput } from "./types.js";

function formatEuro(n: number): string {
  return `€${n.toFixed(2)}`;
}

// Tabella prezzi renderizzata da codice puro, mai dall'LLM (regola d'oro 1): ogni importo
// viene da PriceBreakdown già calcolato in T3.3 — generate-draft.ts non passa mai questi
// numeri all'LLM.
export function renderPriceTable(righe: DraftLineInput[]): string {
  return righe
    .map((riga) => {
      const nome = riga.codiceRisolto ? `${riga.descrizioneLibera} (${riga.codiceRisolto})` : riga.descrizioneLibera;

      if (riga.prezzo) {
        const p = riga.prezzo;
        return `- ${nome} x${riga.quantita}: ${formatEuro(p.prezzoUnitarioNetto)} cad. — imponibile ${formatEuro(p.imponibile)}, IVA ${formatEuro(p.iva)}, totale ${formatEuro(p.totale)}`;
      }

      const motivo = riga.motivoChiarimento ?? "da verificare con l'operatore";
      return `- ${nome} x${riga.quantita}: da verificare — ${motivo}`;
    })
    .join("\n");
}
