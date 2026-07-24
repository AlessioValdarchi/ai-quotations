import { and, or, eq, ilike } from "drizzle-orm";
import { auth } from "../../../auth";
import { getDb } from "../../../lib/db";
import { prodotti } from "@ai-quotations/shared/db";

// Ricerca catalogo per la sostituzione/aggiunta prodotto in modifica preventivo.
// Accessibile a ogni utente autenticato (il prezzo resta sempre dal DB, T3.3).
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Non autenticato" }, { status: 401 });
  }
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return Response.json([]);
  const like = `%${q}%`;
  const rows = await getDb()
    .select({
      id: prodotti.id,
      codice: prodotti.codice,
      marca: prodotti.marca,
      modello: prodotti.modello,
      tipo: prodotti.tipo,
      prezzoListino: prodotti.prezzoListino,
    })
    .from(prodotti)
    .where(
      and(
        eq(prodotti.attivo, true),
        or(
          ilike(prodotti.codice, like),
          ilike(prodotti.marca, like),
          ilike(prodotti.modello, like),
          ilike(prodotti.descrizione, like),
        ),
      ),
    )
    .limit(20);
  return Response.json(rows);
}
