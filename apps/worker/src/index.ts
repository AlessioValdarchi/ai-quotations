import { startHealthServer } from "./health.js";

const port = parseInt(process.env.WORKER_PORT || "3001", 10);

console.log("Worker starting...");
console.log("Database URL:", process.env.DATABASE_URL ? "configured" : "not set");
console.log("Node environment:", process.env.NODE_ENV);

await startHealthServer(port);

console.log(
  "Worker avviato, polling non ancora implementato — health server listening"
);

// Keep process alive
setInterval(() => {
  // noop, just keep the process running
}, 60000);
