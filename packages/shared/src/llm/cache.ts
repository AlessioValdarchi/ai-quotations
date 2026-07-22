import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { LlmCompletionResult, LlmMessage, LlmProviderConfig } from "./types.js";

const CACHE_DIR = path.join(process.cwd(), ".cache", "llm");

function isCacheEnabled(): boolean {
  return process.env.NODE_ENV === "development";
}

function cacheKey(config: LlmProviderConfig, messages: LlmMessage[]): string {
  const raw = JSON.stringify({ model: config.model, messages });
  return createHash("sha256").update(raw).digest("hex");
}

function cacheFilePath(config: LlmProviderConfig, messages: LlmMessage[]): string {
  return path.join(CACHE_DIR, `${cacheKey(config, messages)}.json`);
}

export async function getCachedCompletion(
  config: LlmProviderConfig,
  messages: LlmMessage[],
): Promise<LlmCompletionResult | undefined> {
  if (!isCacheEnabled()) return undefined;
  try {
    const raw = await readFile(cacheFilePath(config, messages), "utf-8");
    return JSON.parse(raw) as LlmCompletionResult;
  } catch {
    return undefined;
  }
}

export async function setCachedCompletion(
  config: LlmProviderConfig,
  messages: LlmMessage[],
  result: LlmCompletionResult,
): Promise<void> {
  if (!isCacheEnabled()) return;
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(cacheFilePath(config, messages), JSON.stringify(result));
}
