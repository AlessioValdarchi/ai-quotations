import { describe, it, expect, vi, afterEach } from "vitest";
import type http from "node:http";
import { getWorkerHealth, startHealthServer } from "./health.js";

describe("worker health", () => {
  it("getWorkerHealth returns ok", () => {
    const health = getWorkerHealth();
    expect(health.status).toBe("ok");
  });
});

describe("startHealthServer", () => {
  let server: http.Server | undefined;

  afterEach(() => {
    server?.close();
    server = undefined;
  });

  async function start(onScan?: () => Promise<"ran" | "busy">): Promise<string> {
    server = await startHealthServer(0, { onScan });
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    return `http://127.0.0.1:${port}`;
  }

  it("GET /health returns ok", async () => {
    const base = await start();
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe("ok");
  });

  it("POST /scan triggers onScan and returns its outcome", async () => {
    const onScan = vi.fn().mockResolvedValue("ran" as const);
    const base = await start(onScan);

    const res = await fetch(`${base}/scan`, { method: "POST" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ran" });
    expect(onScan).toHaveBeenCalledTimes(1);
  });

  it("POST /scan reports 'busy' when a cycle is already running", async () => {
    const base = await start(vi.fn().mockResolvedValue("busy" as const));

    const res = await fetch(`${base}/scan`, { method: "POST" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "busy" });
  });

  it("POST /scan returns 503 when scanning is not wired", async () => {
    const base = await start(undefined);

    const res = await fetch(`${base}/scan`, { method: "POST" });

    expect(res.status).toBe(503);
  });
});
