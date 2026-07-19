import { createHealthCheck } from "@ai-quotations/shared";
import http from "node:http";

export function getWorkerHealth() {
  return createHealthCheck();
}

export function startHealthServer(port: number): Promise<http.Server> {
  const server = http.createServer((req, res) => {
    if (req.url === "/health" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(getWorkerHealth()));
    } else {
      res.writeHead(404);
      res.end("Not Found");
    }
  });

  return new Promise((resolve) => {
    server.listen(port, () => {
      console.log(`Worker health server listening on port ${port}`);
      resolve(server);
    });
  });
}
