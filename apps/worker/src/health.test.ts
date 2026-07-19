import { describe, it, expect } from "vitest";
import { getWorkerHealth } from "./health.js";

describe("worker health", () => {
  it("getWorkerHealth returns ok", () => {
    const health = getWorkerHealth();
    expect(health.status).toBe("ok");
  });
});
