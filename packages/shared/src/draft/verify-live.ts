import { loadLlmConfigFromEnv } from "../llm/env.js";
import { generateDraftEmail } from "./generate-draft.js";
import type { DraftEmailInput } from "./types.js";

const llmConfig = loadLlmConfigFromEnv(process.env);

const scenari: { nome: string; input: DraftEmailInput }[] = [
  {
    nome: "preventivo completo (tutte le righe prezzate)",
    input: {
      clienteNome: "Mario Rossi",
      urgente: false,
      righe: [
        {
          descrizioneLibera: "Filtro aria per motosega",
          quantita: 2,
          codiceRisolto: "FA-002",
          prezzo: {
            prodottoId: 1,
            quantita: 2,
            prezzoListinoUnitario: 11,
            scontoClienteRichiesto: 5,
            scontoApplicato: 5,
            prezzoUnitarioNetto: 10.45,
            imponibile: 20.9,
            iva: 4.6,
            totale: 25.5,
          },
        },
      ],
    },
  },
  {
    nome: "preventivo misto (una riga da verificare)",
    input: {
      clienteNome: "Cooperativa Agricola San Martino",
      urgente: true,
      righe: [
        {
          descrizioneLibera: "Batteria per trattore",
          quantita: 1,
          codiceRisolto: "BT-001",
          prezzo: {
            prodottoId: 2,
            quantita: 1,
            prezzoListinoUnitario: 80,
            scontoClienteRichiesto: 8,
            scontoApplicato: 8,
            prezzoUnitarioNetto: 73.6,
            imponibile: 73.6,
            iva: 16.19,
            totale: 89.79,
          },
        },
        {
          descrizioneLibera: "una lama tipo quella che avevo preso l'altra volta",
          quantita: 1,
          motivoChiarimento: "Prodotto non identificato: descrizione troppo generica",
        },
      ],
    },
  },
];

let errori = 0;
for (const scenario of scenari) {
  console.log(`\n--- ${scenario.nome} ---`);
  try {
    const draft = await generateDraftEmail(llmConfig, scenario.input);
    console.log(`Oggetto: ${draft.oggetto}`);
    console.log(draft.corpo);

    const numeriPrezzo = scenario.input.righe
      .flatMap((r) => (r.prezzo ? [r.prezzo.prezzoUnitarioNetto, r.prezzo.imponibile, r.prezzo.iva, r.prezzo.totale] : []))
      .map((n) => n.toFixed(2));
    const introChiusuraSenzaTabella = draft.corpo.replace(/€[\d.]+/g, "");
    const leak = numeriPrezzo.some((n) => introChiusuraSenzaTabella.includes(n));
    if (leak) {
      console.error("XX L'LLM ha riportato una cifra di prezzo fuori dalla tabella renderizzata da codice.");
      errori++;
    }
  } catch (err) {
    console.error(`XX errore: ${(err as Error).message}`);
    errori++;
  }
}

if (errori > 0) {
  console.error(`\n${errori} scenario/i falliti.`);
  process.exit(1);
}
console.log("\nTutti gli scenari OK.");
