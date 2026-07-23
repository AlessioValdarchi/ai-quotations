export type MatchTarget = "macchina" | "ricambio";

export interface ProductCandidate {
  id: number;
  codice: string;
  marca: string | null;
  modello: string | null;
  descrizione: string | null;
}

export interface MatchSignals {
  exactCode: boolean;
  textScore: number;
  semanticScore: number;
  compatibile?: boolean;
}

export interface ProductMatch {
  prodotto: ProductCandidate;
  score: number;
  signals: MatchSignals;
}
