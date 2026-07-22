import { loadLlmConfigFromEnv } from "./env.js";
import { complete } from "./client.js";

const config = loadLlmConfigFromEnv(process.env);

const result = await complete(config, [
  { role: "user", content: "Rispondi con una sola parola: funziona." },
]);

console.log(`Provider: ${result.provider} (${result.model})`);
console.log(`Risposta: ${result.content}`);
console.log(`Token: in=${result.usage.promptTokens} out=${result.usage.completionTokens}`);
