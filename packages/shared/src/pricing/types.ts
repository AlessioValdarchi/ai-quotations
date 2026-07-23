export type ProductPricingTipo = "macchina" | "ricambio" | "accessorio";

export interface ProductPricingInfo {
  id: number;
  tipo: ProductPricingTipo;
  prezzoListino: number;
}

export interface PriceBreakdown {
  prodottoId: number;
  quantita: number;
  prezzoListinoUnitario: number;
  scontoClienteRichiesto: number;
  scontoApplicato: number;
  prezzoUnitarioNetto: number;
  imponibile: number;
  iva: number;
  totale: number;
}

// Regole hard decise con l'utente per T3.3 (vedi skill pricing-rules): nessun cliente in
// seed supera il 10%, il tetto coincide oggi col massimo attuale ma blocca override futuri.
export const TETTO_SCONTO_MASSIMO_PERCENTUALE = 10;
export const ALIQUOTA_IVA_PERCENTUALE = 22;
