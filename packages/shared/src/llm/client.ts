import OpenAI from "openai";
import { withRetry } from "../retry.js";
import { getCachedCompletion, setCachedCompletion } from "./cache.js";
import { logLlmUsage } from "./log-usage.js";
import type { LlmCompletionResult, LlmConfig, LlmMessage, LlmProviderConfig } from "./types.js";

function isTransientError(err: unknown): boolean {
  const status = (err as { status?: number }).status;
  return status === 429 || (typeof status === "number" && status >= 500);
}

async function callProvider(
  config: LlmProviderConfig,
  messages: LlmMessage[],
): Promise<LlmCompletionResult> {
  const client = new OpenAI({ apiKey: config.apiKey, baseURL: config.baseURL });

  // max_tokens esplicito (visto dal vivo con Groq, T4.3): senza, alcuni provider riservano
  // il completion massimo per il preflight TPM e rifiutano anche richieste minuscole.
  const response = await withRetry(
    () => client.chat.completions.create({ model: config.model, messages, max_tokens: 1024 }),
    { shouldRetry: isTransientError },
  );

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error(`Provider "${config.provider}" ha risposto senza contenuto`);
  }

  return {
    content,
    usage: {
      promptTokens: response.usage?.prompt_tokens ?? 0,
      completionTokens: response.usage?.completion_tokens ?? 0,
    },
    provider: config.provider,
    model: config.model,
  };
}

export async function complete(
  config: LlmConfig,
  messages: LlmMessage[],
): Promise<LlmCompletionResult> {
  const cached = await getCachedCompletion(config.primary, messages);
  if (cached) return cached;

  let result: LlmCompletionResult;
  try {
    result = await callProvider(config.primary, messages);
  } catch (primaryErr) {
    if (!config.fallback) throw primaryErr;
    result = await callProvider(config.fallback, messages);
  }

  logLlmUsage(result);
  await setCachedCompletion(config.primary, messages, result);
  return result;
}
