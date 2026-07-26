import { complete } from "../llm/client.js";
import type { LlmConfig } from "../llm/types.js";
import { renderPriceTable } from "./render-price-table.js";
import { DraftLlmOutputSchema, type DraftEmail, type DraftEmailInput } from "./types.js";

const SYSTEM_PROMPT = `Sei un assistente commerciale di un rivenditore italiano di macchine
agricole e ricambi. Scrivi SOLO il testo di accompagnamento (introduzione e chiusura) di
un'email di risposta a una richiesta di preventivo, tono commerciale italiano, cortese e
diretto.

REGOLA ASSOLUTA: non menzionare, calcolare o inventare MAI un prezzo, uno sconto o un
importo in euro — non li conosci e non ti vengono forniti. La tabella con i prezzi viene
aggiunta automaticamente dal sistema dopo la tua introduzione. Se ti viene segnalato che
alcuni articoli sono "da verificare", accenna genericamente che serviranno informazioni
aggiuntive per completare il preventivo, senza specificare importi.

Rispondi SOLO con un oggetto JSON valido, senza altro testo, nella forma esatta:
{"oggetto": "<oggetto email>", "introduzione": "<saluto e intro>", "chiusura": "<chiusura>"}`;

function buildUserMessage(input: DraftEmailInput): string {
  const righeDescrizione = input.righe
    .map((r) => `- ${r.descrizioneLibera} (quantità ${r.quantita})${r.prezzo ? "" : " — da verificare"}`)
    .join("\n");

  return `Cliente: ${input.clienteNome ?? "(non specificato)"}
Urgente: ${input.urgente ? "sì" : "no"}
Articoli richiesti (nessun prezzo, non menzionarli):
${righeDescrizione}`;
}

// L'LLM riceve solo descrizioni/quantità (mai PriceBreakdown) — la tabella prezzi è
// composta da codice puro (regola d'oro 1). Output LLM validato con Zod (regola d'oro 7).
export async function generateDraftEmail(
  llmConfig: LlmConfig,
  input: DraftEmailInput,
): Promise<DraftEmail> {
  const result = await complete(llmConfig, [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: buildUserMessage(input) },
  ]);

  let parsed: unknown;
  try {
    parsed = JSON.parse(result.content);
  } catch {
    throw new Error(`Generazione bozza fallita: risposta LLM non è JSON valido: "${result.content}"`);
  }

  const { oggetto, introduzione, chiusura } = DraftLlmOutputSchema.parse(parsed);
  const tabellaPrezzi = renderPriceTable(input.righe);
  const prosa = `${introduzione}\n\n${chiusura}`;

  return {
    oggetto,
    corpo: `${introduzione}\n\n${tabellaPrezzi}\n\n${chiusura}`,
    prosa,
  };
}
