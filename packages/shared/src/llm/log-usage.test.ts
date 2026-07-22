import { describe, it, expect, vi, afterEach } from "vitest";
import { logLlmUsage } from "./log-usage.js";
import type { LlmCompletionResult } from "./types.js";

describe("logLlmUsage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs provider, model, token counts and cost", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const result: LlmCompletionResult = {
      content: "risposta",
      usage: { promptTokens: 100, completionTokens: 50 },
      provider: "gemini",
      model: "gemini-2.0-flash",
    };

    logLlmUsage(result);

    expect(spy).toHaveBeenCalledTimes(1);
    const line = spy.mock.calls[0][0] as string;
    expect(line).toContain("provider=gemini");
    expect(line).toContain("model=gemini-2.0-flash");
    expect(line).toContain("tokens_in=100");
    expect(line).toContain("tokens_out=50");
    expect(line).toContain("cost_usd=");
  });
});
