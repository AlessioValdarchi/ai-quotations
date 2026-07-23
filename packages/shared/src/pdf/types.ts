import type { PriceBreakdown } from "../pricing/types.js";

export interface QuotePdfLine {
  descrizione: string;
  quantita: number;
  prezzo?: PriceBreakdown;
}

export interface QuotePdfInput {
  numeroPreventivo: string;
  data: string;
  clienteNome?: string;
  righe: QuotePdfLine[];
  validitaGiorni: number;
}
