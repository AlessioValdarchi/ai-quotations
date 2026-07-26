import { z } from "zod";
import type { PriceBreakdown } from "../pricing/types.js";

export interface DraftLineInput {
  descrizioneLibera: string;
  quantita: number;
  codiceRisolto?: string;
  prezzo?: PriceBreakdown;
  motivoChiarimento?: string;
}

export interface DraftEmailInput {
  clienteNome?: string;
  urgente: boolean;
  righe: DraftLineInput[];
}

export interface DraftEmail {
  oggetto: string;
  corpo: string;
  // Solo la prosa (introduzione + chiusura), senza la tabella prezzi: è il corpo editabile che
  // l'operatore modifica dal dettaglio (la tabella viene riappesa dal DB in composizione).
  prosa: string;
}

// Output LLM validato con Zod (regola d'oro 7): solo prosa, mai un prezzo (l'LLM non riceve
// mai dati di prezzo in input, vedi generate-draft.ts).
export const DraftLlmOutputSchema = z.object({
  oggetto: z.string(),
  introduzione: z.string(),
  chiusura: z.string(),
});
export type DraftLlmOutput = z.infer<typeof DraftLlmOutputSchema>;
