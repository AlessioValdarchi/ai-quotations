import { describe, it, expect } from "vitest";
import { loadLlmConfigFromEnv } from "./env.js";

const baseEnv = {
  LLM_PROVIDER: "gemini",
  LLM_API_KEY: "gemini-key",
  LLM_MODEL: "gemini-2.0-flash",
  LLM_BASE_URL: "https://generativelanguage.googleapis.com/v1beta/openai/",
};

describe("loadLlmConfigFromEnv", () => {
  it("reads primary config from env vars", () => {
    const config = loadLlmConfigFromEnv(baseEnv);

    expect(config.primary).toEqual({
      provider: "gemini",
      apiKey: "gemini-key",
      model: "gemini-2.0-flash",
      baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    });
    expect(config.fallback).toBeUndefined();
  });

  it("reads fallback config when LLM_FALLBACK_PROVIDER is set", () => {
    const config = loadLlmConfigFromEnv({
      ...baseEnv,
      LLM_FALLBACK_PROVIDER: "groq",
      LLM_FALLBACK_API_KEY: "groq-key",
      LLM_FALLBACK_MODEL: "llama-3.3-70b-versatile",
      LLM_FALLBACK_BASE_URL: "https://api.groq.com/openai/v1",
    });

    expect(config.fallback).toEqual({
      provider: "groq",
      apiKey: "groq-key",
      model: "llama-3.3-70b-versatile",
      baseURL: "https://api.groq.com/openai/v1",
    });
  });

  it("throws a clear error when required primary vars are missing", () => {
    expect(() => loadLlmConfigFromEnv({ LLM_PROVIDER: "gemini" })).toThrow();
  });
});
