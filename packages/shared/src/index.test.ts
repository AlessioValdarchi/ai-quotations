import { describe, it, expect } from "vitest";
import { HealthCheckSchema, createHealthCheck } from "./index.js";

describe("shared package", () => {
  it("HealthCheckSchema validates ok status", () => {
    const result = HealthCheckSchema.parse({ status: "ok" });
    expect(result.status).toBe("ok");
  });

  it("createHealthCheck returns ok", () => {
    const health = createHealthCheck();
    expect(health.status).toBe("ok");
  });
});
