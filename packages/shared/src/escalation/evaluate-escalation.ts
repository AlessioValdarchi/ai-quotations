import { SOGLIA_CONFIDENZA_CLASSIFICAZIONE, SOGLIA_CONFIDENZA_MATCH } from "./types.js";
import type { EscalationInput, EscalationResult } from "./types.js";

// Nessun prezzo generato senza dati certi (regola d'oro 1) e nessuna valutazione di usato
// automatica (regola d'oro 5) — meglio troppa escalation che un prezzo sbagliato (rischio
// principale segnalato dal piano per la Fase 3).
export function evaluateEscalation(input: EscalationInput): EscalationResult {
  const motivi: string[] = [];

  if (input.classe === "permuta") {
    motivi.push("Permuta: valutazione dell'usato sempre umana");
  }

  if (input.classificationConfidence < SOGLIA_CONFIDENZA_CLASSIFICAZIONE) {
    motivi.push(`Bassa confidenza di classificazione (${input.classificationConfidence})`);
  }

  for (const riga of input.righe) {
    if (!riga.match || !riga.prezzo) {
      motivi.push(`Prodotto non identificato: ${riga.descrizioneLibera}`);
    } else if (riga.match.score < SOGLIA_CONFIDENZA_MATCH) {
      motivi.push(`Bassa confidenza di match per: ${riga.descrizioneLibera} (${riga.match.score})`);
    }
  }

  return { escalation: motivi.length > 0, motivi };
}
