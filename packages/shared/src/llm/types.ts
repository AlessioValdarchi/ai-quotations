import { z } from "zod";

export const LlmProviderConfigSchema = z.object({
  provider: z.string(),
  apiKey: z.string().min(1),
  model: z.string().min(1),
  baseURL: z.string().url(),
});
export type LlmProviderConfig = z.infer<typeof LlmProviderConfigSchema>;

export const LlmConfigSchema = z.object({
  primary: LlmProviderConfigSchema,
  fallback: LlmProviderConfigSchema.optional(),
});
export type LlmConfig = z.infer<typeof LlmConfigSchema>;

export const LlmMessageSchema = z.object({
  role: z.enum(["system", "user", "assistant"]),
  content: z.string(),
});
export type LlmMessage = z.infer<typeof LlmMessageSchema>;

export const LlmUsageSchema = z.object({
  promptTokens: z.number().nonnegative(),
  completionTokens: z.number().nonnegative(),
});
export type LlmUsage = z.infer<typeof LlmUsageSchema>;

export const LlmCompletionResultSchema = z.object({
  content: z.string(),
  usage: LlmUsageSchema,
  provider: z.string(),
  model: z.string(),
});
export type LlmCompletionResult = z.infer<typeof LlmCompletionResultSchema>;
