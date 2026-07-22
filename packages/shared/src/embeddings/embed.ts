import { pipeline, env, type FeatureExtractionPipeline } from "@huggingface/transformers";
import path from "node:path";

env.cacheDir = path.join(process.cwd(), ".cache", "transformers");

const MODEL = "intfloat/multilingual-e5-small";

// Singleton lazy: il modello (~120MB) va scaricato/caricato una sola volta per processo,
// non ad ogni chiamata (pattern Node consigliato da Transformers.js).
let extractorPromise: Promise<FeatureExtractionPipeline> | undefined;

function getExtractor(): Promise<FeatureExtractionPipeline> {
  if (!extractorPromise) {
    extractorPromise = pipeline("feature-extraction", MODEL);
  }
  return extractorPromise;
}

async function embedTexts(prefixedTexts: string[]): Promise<number[][]> {
  const extractor = await getExtractor();
  const output = await extractor(prefixedTexts, { pooling: "mean", normalize: true });
  return output.tolist();
}

// Convenzione e5: i testi indicizzati (documenti) vanno prefissati con "passage: ".
export async function embedPassages(texts: string[]): Promise<number[][]> {
  return embedTexts(texts.map((t) => `passage: ${t}`));
}

// Convenzione e5: le query di ricerca vanno prefissate con "query: ".
export async function embedQuery(text: string): Promise<number[]> {
  const [vector] = await embedTexts([`query: ${text}`]);
  return vector;
}
