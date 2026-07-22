import { asc, cosineDistance, isNotNull, sql } from "drizzle-orm";
import { prodotti, type Db } from "../db/index.js";
import { embedQuery } from "./embed.js";

export interface CatalogSearchResult {
  id: number;
  codice: string;
  marca: string | null;
  modello: string | null;
  descrizione: string | null;
  distance: number;
}

// Similarità vettoriale pura, nessun filtro/rerank — il matching ibrido completo
// (codici esatti, full-text, compatibilità ricambi) è T3.2, non anticipato qui.
export async function searchCatalog(db: Db, query: string, k = 5): Promise<CatalogSearchResult[]> {
  const queryVector = await embedQuery(query);
  const distance = sql<number>`${cosineDistance(prodotti.embedding, queryVector)}`;

  return db
    .select({
      id: prodotti.id,
      codice: prodotti.codice,
      marca: prodotti.marca,
      modello: prodotti.modello,
      descrizione: prodotti.descrizione,
      distance,
    })
    .from(prodotti)
    .where(isNotNull(prodotti.embedding))
    .orderBy(asc(distance))
    .limit(k);
}
