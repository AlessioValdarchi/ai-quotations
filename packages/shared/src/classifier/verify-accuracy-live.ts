import { loadLlmConfigFromEnv } from "../llm/env.js";
import { classifyEmail } from "./classify.js";
import { labeledTestEmails } from "./test-emails.js";

const llmConfig = loadLlmConfigFromEnv(process.env);

let correct = 0;
for (const email of labeledTestEmails) {
  const result = await classifyEmail(llmConfig, { subject: email.subject, body: email.body });
  const ok = result.class === email.expectedClass;
  if (ok) correct++;
  console.log(
    `[${ok ? "OK" : "XX"}] #${email.id} atteso=${email.expectedClass} ottenuto=${result.class} (confidence=${result.confidence})`,
  );
}

const total = labeledTestEmails.length;
const accuracy = correct / total;
console.log(`\nAccuratezza: ${correct}/${total} (${(accuracy * 100).toFixed(1)}%)`);

const MIN_ACCURACY = 11 / 12; // criterio del piano: ≥11/12
if (accuracy < MIN_ACCURACY) {
  console.error(`Sotto soglia richiesta (${(MIN_ACCURACY * 100).toFixed(1)}%)`);
  process.exit(1);
}
