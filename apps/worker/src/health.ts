import { createHealthCheck } from "@ai-quotations/shared";
import http from "node:http";
import type { ScanOutcome } from "./scan-runner.js";

export function getWorkerHealth() {
  return createHealthCheck();
}

export interface HealthServerOptions {
  // Trigger manuale "Scansiona ora" (T5.5): lancia subito un giro completo attraverso lo stesso
  // lock del ciclo schedulato. Endpoint solo su rete interna (come /health), trigger autenticato
  // lato web (Auth.js). Assente => scansione non cablata.
  onScan?: () => Promise<ScanOutcome>;
}

export function startHealthServer(
  port: number,
  options: HealthServerOptions = {},
): Promise<http.Server> {
  const server = http.createServer((req, res) => {
    if (req.url === "/health" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(getWorkerHealth()));
      return;
    }

    if (req.url === "/scan" && req.method === "POST") {
      if (!options.onScan) {
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "scan non disponibile" }));
        return;
      }
      options.onScan().then(
        (status) => {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ status }));
        },
        (err) => {
          console.error("Errore durante /scan:", err);
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "scan fallito" }));
        },
      );
      return;
    }

    res.writeHead(404);
    res.end("Not Found");
  });

  return new Promise((resolve) => {
    server.listen(port, () => {
      console.log(`Worker health server listening on port ${port}`);
      resolve(server);
    });
  });
}
