import { LlmConfigSchema, type LlmConfig } from "./types.js";

export function loadLlmConfigFromEnv(env: Record<string, string | undefined>): LlmConfig {
  return LlmConfigSchema.parse({
    primary: {
      provider: env.LLM_PROVIDER,
      apiKey: env.LLM_API_KEY,
      model: env.LLM_MODEL,
      baseURL: env.LLM_BASE_URL,
    },
    fallback: env.LLM_FALLBACK_PROVIDER
      ? {
          provider: env.LLM_FALLBACK_PROVIDER,
          apiKey: env.LLM_FALLBACK_API_KEY,
          model: env.LLM_FALLBACK_MODEL,
          baseURL: env.LLM_FALLBACK_BASE_URL,
        }
      : undefined,
  });
}
