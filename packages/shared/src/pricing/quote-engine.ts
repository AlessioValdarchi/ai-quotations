import { eq } from "drizzle-orm";
import { clienti, prodotti, type Db } from "../db/index.js";
import { calculateLinePrice } from "./calculate-price.js";
import type { PriceBreakdown } from "./types.js";

export interface CalculatePriceForProductInput {
  prodottoId: number;
  quantita: number;
  clienteId?: number;
}

// Prezzo sempre dal DB (regola d'oro 1): prodotto e sconto cliente sono rifetchati qui,
// mai passati da uno step precedente della pipeline (es. il matching di T3.2) — evita di
// lavorare su un prezzo o uno sconto stale. Prodotto assente/non attivo -> undefined
// (nessun prezzo generato: segnale per l'escalation di T3.4, non gestita in questo task).
export async function calculatePriceForProduct(
  db: Db,
  input: CalculatePriceForProductInput,
): Promise<PriceBreakdown | undefined> {
  const [prodotto] = await db
    .select({
      id: prodotti.id,
      tipo: prodotti.tipo,
      prezzoListino: prodotti.prezzoListino,
      attivo: prodotti.attivo,
    })
    .from(prodotti)
    .where(eq(prodotti.id, input.prodottoId))
    .limit(1);

  if (!prodotto || !prodotto.attivo) return undefined;

  let scontoCliente = 0;
  if (input.clienteId !== undefined) {
    const [cliente] = await db
      .select({ scontoPercentuale: clienti.scontoPercentuale })
      .from(clienti)
      .where(eq(clienti.id, input.clienteId))
      .limit(1);
    if (cliente) scontoCliente = Number(cliente.scontoPercentuale);
  }

  return calculateLinePrice(
    { id: prodotto.id, tipo: prodotto.tipo, prezzoListino: Number(prodotto.prezzoListino) },
    input.quantita,
    scontoCliente,
  );
}
