import { loadLlmConfigFromEnv } from "../llm/env.js";
import { extractEmailData } from "./extract.js";
import { labeledTestEmails } from "../classifier/test-emails.js";
import { QUOTE_CLASSES } from "../classifier/types.js";

const llmConfig = loadLlmConfigFromEnv(process.env);

function normalize(s?: string): string {
  return (s ?? "").toLowerCase().trim();
}

// Match tollerante: l'LLM può riformulare leggermente il testo, ma marca/modello devono
// comparire in entrambe le direzioni (utile quando uno dei due è un sottostringa dell'altro).
function looseMatch(actual?: string, expected?: string): boolean {
  if (expected === undefined) return true;
  const a = normalize(actual);
  const e = normalize(expected);
  return a.includes(e) || e.includes(a);
}

const emailsToCheck = labeledTestEmails.filter(
  (e) => QUOTE_CLASSES.includes(e.expectedClass) && e.expectedExtraction,
);

let correct = 0;
for (const email of emailsToCheck) {
  const result = await extractEmailData(llmConfig, { subject: email.subject, body: email.body });
  const expected = email.expectedExtraction!;

  const prodottiOk = expected.prodotti.every((expProd) =>
    result.prodotti.some(
      (actProd) =>
        looseMatch(actProd.marca, expProd.marca) &&
        looseMatch(actProd.modello, expProd.modello) &&
        (expProd.quantita === undefined || actProd.quantita === expProd.quantita),
    ),
  );
  const urgenteOk = result.urgente === expected.urgente;
  const usatoOk =
    expected.usato === undefined ||
    (looseMatch(result.usato?.marca, expected.usato.marca) &&
      looseMatch(result.usato?.modello, expected.usato.modello) &&
      (expected.usato.oreLavoro === undefined ||
        result.usato?.oreLavoro === expected.usato.oreLavoro));

  const ok = prodottiOk && urgenteOk && usatoOk;
  if (ok) correct++;

  console.log(
    `[${ok ? "OK" : "XX"}] #${email.id} prodotti=${prodottiOk ? "ok" : "MISMATCH"} urgente=${urgenteOk ? "ok" : "MISMATCH"} usato=${usatoOk ? "ok" : "MISMATCH"}`,
  );
  if (!ok) {
    console.log(`   atteso:   ${JSON.stringify(expected)}`);
    console.log(`   ottenuto: ${JSON.stringify(result)}`);
  }
}

const total = emailsToCheck.length;
console.log(`\nAccuratezza estrazione: ${correct}/${total}`);

if (correct < total) {
  console.error("Non tutti i casi facili/medi sono estratti correttamente.");
  process.exit(1);
}
