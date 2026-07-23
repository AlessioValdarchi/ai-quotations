import type { EmailClass } from "../classifier/types.js";
import type { ProductMatch } from "../matching/types.js";
import type { PriceBreakdown } from "../pricing/types.js";

export interface LineOutcome {
  descrizioneLibera: string;
  match?: ProductMatch;
  prezzo?: PriceBreakdown;
}

export interface EscalationInput {
  classe: EmailClass;
  classificationConfidence: number;
  righe: LineOutcome[];
}

export interface EscalationResult {
  escalation: boolean;
  motivi: string[];
}

// ponytail: soglie hardcoded, bias deliberatamente aggressivo verso l'escalation (richiesto
// dal piano: "meglio troppa escalation che un prezzo sbagliato"), tuning rimandato a dopo
// la demo finale (stesso trattamento dato alle soglie di matching in T3.2).
export const SOGLIA_CONFIDENZA_CLASSIFICAZIONE = 0.5;
export const SOGLIA_CONFIDENZA_MATCH = 0.3;
