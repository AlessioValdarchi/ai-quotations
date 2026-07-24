import { startHealthServer } from "./health.js";
import { createDb } from "@ai-quotations/shared/db";
import { loadLlmConfigFromEnv } from "@ai-quotations/shared/llm";
import { createPollerDb } from "./mail-poller-db.js";
import { pollAllCaselle, type PollOptions } from "./mail-poller.js";
import { createScanRunner } from "./scan-runner.js";

const port = parseInt(process.env.WORKER_PORT || "3001", 10);
const pollIntervalMinutes = parseInt(process.env.POLLING_INTERVAL_MINUTES || "5", 10);
const pollIntervalMs = pollIntervalMinutes * 60_000;
// In sviluppo POLLING_ENABLED=false evita di bruciare quota LLM con un giro automatico ogni 5 min;
// "Scansiona ora" (POST /scan) resta comunque disponibile per un giro on-demand.
const pollingEnabled = process.env.POLLING_ENABLED !== "false";
const attachmentsDir = process.env.ATTACHMENTS_DIR || "./data/attachments";
const llmConfig = loadLlmConfigFromEnv(process.env);

const pollOptions: PollOptions = {
  casellaTimeoutMs: process.env.POLLING_CASELLA_TIMEOUT_MS
    ? parseInt(process.env.POLLING_CASELLA_TIMEOUT_MS, 10)
    : undefined,
  maxBodyChars: process.env.MAX_EMAIL_BODY_CHARS
    ? parseInt(process.env.MAX_EMAIL_BODY_CHARS, 10)
    : undefined,
};

console.log("Worker starting...");
console.log("Database URL:", process.env.DATABASE_URL ? "configured" : "not set");
console.log("Node environment:", process.env.NODE_ENV);

const db = createDb();
const pollerDb = createPollerDb(db);
const scanRunner = createScanRunner();

// Un solo giro alla volta: sia il tick schedulato sia "Scansiona ora" passano dal lock condiviso.
function runCycle() {
  return scanRunner.runIfIdle(async () => {
    await pollAllCaselle(pollerDb, db, attachmentsDir, llmConfig, pollOptions);
  });
}

// "Scansiona ora" è sempre cablato, anche con POLLING_ENABLED=false (trigger manuale on-demand).
await startHealthServer(port, {
  onScan: async () => {
    const outcome = await runCycle();
    if (outcome === "busy") console.log("Scansiona ora: giro già in corso, ignorato.");
    return outcome;
  },
});

if (pollingEnabled) {
  console.log(`Worker avviato, polling ogni ${pollIntervalMinutes} min su ${attachmentsDir}`);
  await runCycle().catch((err) => console.error("Errore nel ciclo di polling:", err));
  setInterval(() => {
    runCycle().catch((err) => console.error("Errore nel ciclo di polling:", err));
  }, pollIntervalMs);
} else {
  console.log('Polling automatico disattivato (POLLING_ENABLED=false). Usa "Scansiona ora".');
}
