import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../db/schema.js";
import { loadLlmConfigFromEnv } from "../llm/env.js";
import { extractEmailData } from "../extraction/extract.js";
import { matchCatalog } from "./match.js";
import { labeledTestEmails } from "../classifier/test-emails.js";
import { QUOTE_CLASSES } from "../classifier/types.js";
import type { MatchTarget } from "./types.js";

const connectionString =
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/ai_quotations";

const pool = new Pool({ connectionString });
const db = drizzle({ client: pool, schema });
const llmConfig = loadLlmConfigFromEnv(process.env);

function targetFor(expectedClass: string): MatchTarget {
  return expectedClass === "preventivo_ricambio" ? "ricambio" : "macchina";
}

const emailsToCheck = labeledTestEmails.filter(
  (e) => QUOTE_CLASSES.includes(e.expectedClass) && e.expectedMatch,
);

let correct = 0;
for (const email of emailsToCheck) {
  const extracted = await extractEmailData(llmConfig, { subject: email.subject, body: email.body });
  const line = extracted.prodotti[0];

  if (!line) {
    console.log(`[XX] #${email.id} atteso=${email.expectedMatch} — nessun prodotto estratto`);
    continue;
  }

  const target = targetFor(email.expectedClass);
  const matches = await matchCatalog(db, line, target);
  const top = matches[0];
  const ok = top?.prodotto.codice === email.expectedMatch;
  if (ok) correct++;

  console.log(
    `[${ok ? "OK" : "XX"}] #${email.id} atteso=${email.expectedMatch} ottenuto=${top?.prodotto.codice ?? "(nessuno)"} score=${top ? top.score.toFixed(3) : "-"}`,
  );
}

const total = emailsToCheck.length;
console.log(`\nAccuratezza matching: ${correct}/${total}`);

await pool.end();

const MIN_ACCURACY = 5 / 7; // criterio del piano: >= 5/7
if (correct / total < MIN_ACCURACY) {
  console.error(`Sotto soglia richiesta (>= ${(MIN_ACCURACY * 100).toFixed(0)}%)`);
  process.exit(1);
}
