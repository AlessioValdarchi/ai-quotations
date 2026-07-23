import type { PriceBreakdown, ProductPricingInfo } from "./types.js";
import { ALIQUOTA_IVA_PERCENTUALE, TETTO_SCONTO_MASSIMO_PERCENTUALE } from "./types.js";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// Prezzo sempre dal DB (regola d'oro 1): questa funzione è pura e deterministica, nessuna
// stima. Regola hard (dati storico_preventivi reali, 8/8 righe macchina): le macchine non
// hanno mai sconto cliente, solo ricambi/accessori — e comunque mai oltre il tetto massimo.
export function calculateLinePrice(
  prodotto: ProductPricingInfo,
  quantita: number,
  scontoClientePercentuale = 0,
): PriceBreakdown {
  if (quantita <= 0) throw new Error("quantita deve essere positiva");

  const scontoApplicato =
    prodotto.tipo === "macchina" ? 0 : Math.min(scontoClientePercentuale, TETTO_SCONTO_MASSIMO_PERCENTUALE);

  const prezzoUnitarioNetto = round2(prodotto.prezzoListino * (1 - scontoApplicato / 100));
  const imponibile = round2(prezzoUnitarioNetto * quantita);
  const iva = round2(imponibile * (ALIQUOTA_IVA_PERCENTUALE / 100));
  const totale = round2(imponibile + iva);

  return {
    prodottoId: prodotto.id,
    quantita,
    prezzoListinoUnitario: prodotto.prezzoListino,
    scontoClienteRichiesto: scontoClientePercentuale,
    scontoApplicato,
    prezzoUnitarioNetto,
    imponibile,
    iva,
    totale,
  };
}
