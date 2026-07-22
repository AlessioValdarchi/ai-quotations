import type { LlmCompletionResult } from "./types.js";

// ponytail: solo modelli free-tier per ora (costo 0), aggiungere voci vere quando
// arriva un provider a pagamento in produzione.
const COST_PER_1K_TOKENS: Record<string, { input: number; output: number }> = {};

export function logLlmUsage(result: LlmCompletionResult): void {
  const cost = COST_PER_1K_TOKENS[result.model] ?? { input: 0, output: 0 };
  const costUsd =
    (result.usage.promptTokens / 1000) * cost.input +
    (result.usage.completionTokens / 1000) * cost.output;

  console.log(
    `[llm] provider=${result.provider} model=${result.model} ` +
      `tokens_in=${result.usage.promptTokens} tokens_out=${result.usage.completionTokens} ` +
      `cost_usd=${costUsd.toFixed(4)}`,
  );
}
