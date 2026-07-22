import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { rm } from "node:fs/promises";
import path from "node:path";
import { getCachedCompletion, setCachedCompletion } from "./cache.js";
import type { LlmProviderConfig, LlmMessage, LlmCompletionResult } from "./types.js";

const CACHE_DIR = path.join(process.cwd(), ".cache", "llm");

const config: LlmProviderConfig = {
  provider: "gemini",
  apiKey: "key",
  model: "gemini-2.0-flash",
  baseURL: "https://example.com",
};
const messages: LlmMessage[] = [{ role: "user", content: "ciao" }];
const result: LlmCompletionResult = {
  content: "risposta",
  usage: { promptTokens: 5, completionTokens: 3 },
  provider: "gemini",
  model: "gemini-2.0-flash",
};

describe("llm cache", () => {
  beforeEach(async () => {
    vi.stubEnv("NODE_ENV", "development");
    await rm(CACHE_DIR, { recursive: true, force: true });
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(CACHE_DIR, { recursive: true, force: true });
  });

  it("returns undefined on a cache miss", async () => {
    const cached = await getCachedCompletion(config, messages);
    expect(cached).toBeUndefined();
  });

  it("returns the stored result after a set for the same key", async () => {
    await setCachedCompletion(config, messages, result);

    const cached = await getCachedCompletion(config, messages);

    expect(cached).toEqual(result);
  });

  it("misses for a different message content (different cache key)", async () => {
    await setCachedCompletion(config, messages, result);

    const cached = await getCachedCompletion(config, [{ role: "user", content: "altro" }]);

    expect(cached).toBeUndefined();
  });

  it("is disabled outside development (NODE_ENV=production)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await setCachedCompletion(config, messages, result);

    const cached = await getCachedCompletion(config, messages);

    expect(cached).toBeUndefined();
  });
});
