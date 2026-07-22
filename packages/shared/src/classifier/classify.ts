import { complete } from "../llm/client.js";
import type { LlmConfig } from "../llm/types.js";
import { ClassificationResultSchema, type ClassificationResult } from "./types.js";

const SYSTEM_PROMPT = `Sei un assistente che classifica le email in arrivo di un rivenditore
di macchine agricole (trattori, motoseghe, decespugliatori, rasaerba) e relativi ricambi.

Classi possibili:
- preventivo_macchina: richiesta di prezzo/disponibilità per una macchina intera.
- preventivo_ricambio: richiesta di prezzo/disponibilità per un ricambio.
- permuta: il cliente propone di consegnare un usato in cambio di sconto sul nuovo.
- richiesta_documentale: richiesta di manuali, schede tecniche, copie fatture/garanzie.
- amministrativa: solleciti di pagamento, reclami, appuntamenti di assistenza.
- spam: newsletter, marketing di terzi, phishing, email non pertinenti.

Priorità in caso di segnali multipli: permuta > preventivo_macchina/preventivo_ricambio >
richiesta_documentale > amministrativa > spam. In caso di dubbio reale tra due classi,
preferire quella che porta a revisione umana (preventivo_* o permuta) piuttosto che
spam/amministrativa: il costo di scartare un vero preventivo è molto più alto del contrario.

Rispondi SOLO con un oggetto JSON valido, senza altro testo, nella forma esatta:
{"class": "<una delle 6 classi qui sopra>", "confidence": <numero 0-1>}`;

export interface EmailToClassify {
  subject?: string;
  body?: string;
}

export async function classifyEmail(
  llmConfig: LlmConfig,
  email: EmailToClassify,
): Promise<ClassificationResult> {
  const userMessage = `Oggetto: ${email.subject ?? "(nessuno)"}\n\nCorpo:\n${email.body ?? "(vuoto)"}`;

  const result = await complete(llmConfig, [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: userMessage },
  ]);

  let parsed: unknown;
  try {
    parsed = JSON.parse(result.content);
  } catch {
    throw new Error(`Classificazione fallita: risposta LLM non è JSON valido: "${result.content}"`);
  }

  return ClassificationResultSchema.parse(parsed);
}
