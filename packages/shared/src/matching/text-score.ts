function tokenize(text: string): Set<string> {
  const normalized = text.toLowerCase().replace(/[^a-z0-9À-ÿ\s]/g, " ");
  return new Set(normalized.split(/\s+/).filter(Boolean));
}

// Recall dei token della query nel candidato: quanto del testo cercato (marca/modello
// estratti) compare nel candidato di catalogo. Non simmetrico (Jaccard penalizzerebbe
// ingiustamente descrizioni candidate più lunghe della query).
export function textScore(query: string, candidate: string): number {
  const queryTokens = tokenize(query);
  if (queryTokens.size === 0) return 0;

  const candidateTokens = tokenize(candidate);
  let matched = 0;
  for (const token of queryTokens) {
    if (candidateTokens.has(token)) matched++;
  }
  return matched / queryTokens.size;
}
