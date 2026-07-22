import { complete } from "../llm/client.js";
import type { LlmConfig } from "../llm/types.js";
import { ExtractedEmailDataSchema, type ExtractedEmailData } from "./types.js";

const SYSTEM_PROMPT = `Sei un assistente che estrae dati strutturati da email di clienti di
un rivenditore di macchine agricole (trattori, motoseghe, decespugliatori, rasaerba) e
relativi ricambi. Non inventare mai dati non presenti nel testo: ometti i campi opzionali
quando l'informazione non c'è.

Per ogni prodotto/ricambio citato estrai: marca e modello della MACCHINA coinvolta (per un
ricambio è la macchina a cui è destinato, es. "lama per rasaerba Honda HRX" → marca=Honda,
modello=HRX...), descrizioneLibera (il testo con cui il cliente descrive cosa vuole),
quantità (default 1 se non specificata).

Estrai anche, se presenti: nome del cliente (dalla firma), se la richiesta è urgente
(parole come "urgente", "il prima possibile", una scadenza esplicita), riferimenti a un
ordine/preventivo passato (numero ordine o frase tipo "come l'ultima volta"), e per le
permute i dati identificativi dell'usato (marca, modello, anno, ore di lavoro).

MAI un prezzo o una valutazione economica dell'usato: quella è sempre umana.

Rispondi SOLO con un oggetto JSON valido, senza altro testo, nella forma esatta:
{"prodotti": [{"marca": "...", "modello": "...", "descrizioneLibera": "...", "quantita": 1}],
 "clienteNome": "...", "urgente": false, "riferimentoOrdinePassato": "...",
 "usato": {"marca": "...", "modello": "...", "anno": 2020, "oreLavoro": 3000}}`;

export interface EmailToExtract {
  subject?: string;
  body?: string;
}

export async function extractEmailData(
  llmConfig: LlmConfig,
  email: EmailToExtract,
): Promise<ExtractedEmailData> {
  const userMessage = `Oggetto: ${email.subject ?? "(nessuno)"}\n\nCorpo:\n${email.body ?? "(vuoto)"}`;

  const result = await complete(llmConfig, [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: userMessage },
  ]);

  let parsed: unknown;
  try {
    parsed = JSON.parse(result.content);
  } catch {
    throw new Error(`Estrazione fallita: risposta LLM non è JSON valido: "${result.content}"`);
  }

  return ExtractedEmailDataSchema.parse(parsed);
}
