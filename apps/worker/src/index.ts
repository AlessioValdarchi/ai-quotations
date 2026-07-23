import { startHealthServer } from "./health.js";
import { createDb } from "@ai-quotations/shared/db";
import { loadLlmConfigFromEnv } from "@ai-quotations/shared/llm";
import { createPollerDb } from "./mail-poller-db.js";
import { pollAllCaselle } from "./mail-poller.js";

const port = parseInt(process.env.WORKER_PORT || "3001", 10);
const pollIntervalMs = parseInt(process.env.POLL_INTERVAL_MS || "300000", 10);
const attachmentsDir = process.env.ATTACHMENTS_DIR || "./data/attachments";
const llmConfig = loadLlmConfigFromEnv(process.env);

console.log("Worker starting...");
console.log("Database URL:", process.env.DATABASE_URL ? "configured" : "not set");
console.log("Node environment:", process.env.NODE_ENV);

await startHealthServer(port);

const db = createDb();
const pollerDb = createPollerDb(db);

async function pollLoop() {
  try {
    await pollAllCaselle(pollerDb, db, attachmentsDir, llmConfig);
  } catch (err) {
    console.error("Errore nel ciclo di polling:", err);
  }
}

console.log(`Worker avviato, polling ogni ${pollIntervalMs}ms su ${attachmentsDir}`);
await pollLoop();
setInterval(pollLoop, pollIntervalMs);
