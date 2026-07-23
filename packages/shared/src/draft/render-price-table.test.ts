import { describe, it, expect } from "vitest";
import { renderPriceTable } from "./render-price-table.js";
import type { DraftLineInput } from "./types.js";

function prezzo(overrides: Partial<DraftLineInput["prezzo"]> = {}): DraftLineInput["prezzo"] {
  return {
    prodottoId: 1,
    quantita: 2,
    prezzoListinoUnitario: 11,
    scontoClienteRichiesto: 5,
    scontoApplicato: 5,
    prezzoUnitarioNetto: 10.45,
    imponibile: 20.9,
    iva: 4.6,
    totale: 25.5,
    ...overrides,
  };
}

describe("renderPriceTable", () => {
  it("renderizza una riga con prezzo mostrando gli importi da PriceBreakdown", () => {
    const righe: DraftLineInput[] = [
      { descrizioneLibera: "Filtro aria", quantita: 2, codiceRisolto: "FA-002", prezzo: prezzo() },
    ];

    const table = renderPriceTable(righe);

    expect(table).toContain("Filtro aria (FA-002)");
    expect(table).toContain("x2");
    expect(table).toContain("€10.45");
    expect(table).toContain("€20.90");
    expect(table).toContain("€4.60");
    expect(table).toContain("€25.50");
  });

  it("renderizza una riga senza prezzo come 'da verificare' col motivo", () => {
    const righe: DraftLineInput[] = [
      {
        descrizioneLibera: "motosega Stihl MS 291",
        quantita: 1,
        motivoChiarimento: "Prodotto non identificato: motosega Stihl MS 291",
      },
    ];

    const table = renderPriceTable(righe);

    expect(table).toContain("da verificare");
    expect(table).toContain("Prodotto non identificato: motosega Stihl MS 291");
    expect(table).not.toMatch(/€/);
  });

  it("usa un messaggio di default se manca il motivo esplicito", () => {
    const righe: DraftLineInput[] = [{ descrizioneLibera: "pezzo generico", quantita: 1 }];

    const table = renderPriceTable(righe);

    expect(table).toContain("da verificare con l'operatore");
  });

  it("gestisce righe miste (alcune prezzate, altre da verificare) preservando l'ordine", () => {
    const righe: DraftLineInput[] = [
      { descrizioneLibera: "Filtro aria", quantita: 2, codiceRisolto: "FA-002", prezzo: prezzo() },
      { descrizioneLibera: "pezzo sconosciuto", quantita: 1, motivoChiarimento: "non trovato" },
    ];

    const lines = renderPriceTable(righe).split("\n");

    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("Filtro aria");
    expect(lines[1]).toContain("pezzo sconosciuto");
  });
});
