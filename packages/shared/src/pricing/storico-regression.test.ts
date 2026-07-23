import { describe, it, expect } from "vitest";
import { calculateLinePrice } from "./calculate-price.js";
import { macchine, ricambi, clientiSeed, storicoSeed } from "../db/seed-data.js";
import type { ProductPricingInfo } from "./types.js";

// Regressione (criterio piano T3.3), interpretazione concordata con l'utente: gli importi
// storici in storico_preventivi sono dati di sfondo scritti a mano (seed-data.ts), non
// calcolati da una formula — non corrispondono a nessuno sconto/formula pulita (verificato
// dal vivo su Postgres: le macchine hanno sempre prezzo pieno, i ricambi hanno sconti reali
// che non coincidono con clienti.scontoPercentuale). Il test congela l'output del NUOVO
// motore come baseline di regressione (determinismo), non pretende di eguagliare i vecchi
// importi — vedi anche verify-regression-live.ts per il confronto dal vivo con i dati reali.
const prodottiByCodice = new Map([...macchine, ...ricambi].map((p) => [p.codice, p]));
const clientiByRagioneSociale = new Map(clientiSeed.map((c) => [c.ragioneSociale, c]));

describe("calculateLinePrice — regressione su storico_preventivi (seed T0.3)", () => {
  it("congela l'output del motore per ogni riga storica come baseline", () => {
    const results = storicoSeed.map((riga) => {
      const prodottoSeed = prodottiByCodice.get(riga.codice);
      if (!prodottoSeed) throw new Error(`prodotto ${riga.codice} non trovato in seed-data`);
      const cliente = clientiByRagioneSociale.get(riga.cliente);
      if (!cliente) throw new Error(`cliente ${riga.cliente} non trovato in seed-data`);

      const prodotto: ProductPricingInfo = {
        id: 0,
        tipo: prodottoSeed.tipo,
        prezzoListino: Number(prodottoSeed.prezzoListino),
      };

      const breakdown = calculateLinePrice(
        prodotto,
        Number(riga.quantita),
        Number(cliente.scontoPercentuale),
      );

      return {
        numeroPreventivo: riga.numeroPreventivo,
        codice: riga.codice,
        storicoPrezzoUnitario: Number(riga.prezzoUnitario),
        ...breakdown,
      };
    });

    expect(results).toMatchSnapshot();
  });
});
