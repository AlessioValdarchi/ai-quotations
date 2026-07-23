import { and, eq, isNotNull, sql } from "drizzle-orm";
import { cosineDistance } from "drizzle-orm";
import { compatibilita, prodotti, type Db } from "../db/index.js";
import type { ExtractedProductLine } from "../extraction/types.js";
import { embedQuery } from "../embeddings/embed.js";
import { textScore } from "./text-score.js";
import type { MatchTarget, ProductCandidate, ProductMatch } from "./types.js";

const CODE_PATTERN = /\b[A-Z]{2}-\d{2,3}\b/i;

// ponytail: pesi/soglia hardcoded, tuning rimandato a dopo la demo finale (indicato dall'utente).
const TEXT_WEIGHT = 0.5;
const SEMANTIC_WEIGHT = 0.5;
const MACCHINA_RESOLVED_THRESHOLD = 0.15;

interface CandidateRow {
  id: number;
  codice: string;
  marca: string | null;
  modello: string | null;
  descrizione: string | null;
  distance: number;
}

function candidateText(c: { marca: string | null; modello: string | null; descrizione: string | null }): string {
  return [c.marca, c.modello, c.descrizione].filter(Boolean).join(" ");
}

function toCandidate(row: CandidateRow): ProductCandidate {
  return { id: row.id, codice: row.codice, marca: row.marca, modello: row.modello, descrizione: row.descrizione };
}

async function findExactCode(db: Db, text: string, tipo: MatchTarget): Promise<ProductCandidate | undefined> {
  const found = text.match(CODE_PATTERN);
  if (!found) return undefined;

  const [row] = await db
    .select({
      id: prodotti.id,
      codice: prodotti.codice,
      marca: prodotti.marca,
      modello: prodotti.modello,
      descrizione: prodotti.descrizione,
    })
    .from(prodotti)
    .where(and(eq(prodotti.codice, found[0].toUpperCase()), eq(prodotti.tipo, tipo)))
    .limit(1);

  return row;
}

async function rankByQuery(
  db: Db,
  tipo: MatchTarget,
  queryText: string,
  compatMacchinaId?: number,
): Promise<ProductMatch[]> {
  const vector = await embedQuery(queryText);
  const distance = sql<number>`${cosineDistance(prodotti.embedding, vector)}`;
  const conditions = and(eq(prodotti.tipo, tipo), isNotNull(prodotti.embedding));

  const selection = {
    id: prodotti.id,
    codice: prodotti.codice,
    marca: prodotti.marca,
    modello: prodotti.modello,
    descrizione: prodotti.descrizione,
    distance,
  };

  const rows: CandidateRow[] =
    compatMacchinaId === undefined
      ? await db.select(selection).from(prodotti).where(conditions)
      : await db
          .select(selection)
          .from(prodotti)
          .innerJoin(compatibilita, eq(compatibilita.ricambioId, prodotti.id))
          .where(and(conditions, eq(compatibilita.macchinaId, compatMacchinaId)));

  const matches = rows.map((row) => {
    const semanticScore = 1 - row.distance;
    const score = textScore(queryText, candidateText(row));
    return {
      prodotto: toCandidate(row),
      score: TEXT_WEIGHT * score + SEMANTIC_WEIGHT * semanticScore,
      signals: { exactCode: false, textScore: score, semanticScore },
    };
  });

  matches.sort((a, b) => b.score - a.score);
  return matches;
}

// Matching ibrido: codice esatto > full-text+semantico combinato, con filtro compatibilità
// per i ricambi (risolvendo prima la macchina di destinazione). Nessun rerank LLM (deciso
// con l'utente) — algoritmico e deterministico.
export async function matchCatalog(
  db: Db,
  line: ExtractedProductLine,
  target: MatchTarget,
): Promise<ProductMatch[]> {
  const queryText = [line.marca, line.modello].filter(Boolean).join(" ") || line.descrizioneLibera;

  const exact = await findExactCode(db, `${line.descrizioneLibera} ${line.modello ?? ""}`, target);
  if (exact) {
    return [{ prodotto: exact, score: 1, signals: { exactCode: true, textScore: 1, semanticScore: 1 } }];
  }

  if (target === "macchina") {
    return rankByQuery(db, "macchina", queryText);
  }

  const macchinaMatches = await rankByQuery(db, "macchina", queryText);
  const bestMacchina = macchinaMatches[0];
  const macchinaConfidence = bestMacchina?.score ?? 0;
  const macchinaResolved = bestMacchina !== undefined && macchinaConfidence >= MACCHINA_RESOLVED_THRESHOLD;

  const ricambioMatches = await rankByQuery(
    db,
    "ricambio",
    line.descrizioneLibera,
    macchinaResolved ? bestMacchina.prodotto.id : undefined,
  );

  return ricambioMatches.map((m) => ({
    ...m,
    score: macchinaConfidence * m.score,
    signals: { ...m.signals, compatibile: macchinaResolved },
  }));
}
