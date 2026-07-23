import { describe, it, expect } from "vitest";
import { renderQuotePdfHtml } from "./render-template.js";
import type { QuotePdfInput } from "./types.js";

function prezzo(overrides: Partial<QuotePdfInput["righe"][number]["prezzo"]> = {}): QuotePdfInput["righe"][number]["prezzo"] {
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

function input(overrides: Partial<QuotePdfInput> = {}): QuotePdfInput {
  return {
    numeroPreventivo: "2026-001",
    data: "23/07/2026",
    clienteNome: "Mario Rossi",
    validitaGiorni: 30,
    righe: [{ descrizione: "Filtro aria (FA-002)", quantita: 2, prezzo: prezzo() }],
    ...overrides,
  };
}

describe("renderQuotePdfHtml", () => {
  it("include numero preventivo, data e cliente nell'header", () => {
    const html = renderQuotePdfHtml(input());

    expect(html).toContain("2026-001");
    expect(html).toContain("23/07/2026");
    expect(html).toContain("Mario Rossi");
  });

  it("renderizza una riga prezzata con gli importi da PriceBreakdown", () => {
    const html = renderQuotePdfHtml(input());

    expect(html).toContain("Filtro aria (FA-002)");
    expect(html).toContain("€10.45");
    expect(html).toContain("€25.50");
  });

  it("renderizza il totale complessivo sommando le righe prezzate", () => {
    const html = renderQuotePdfHtml(
      input({
        righe: [
          { descrizione: "Riga A", quantita: 1, prezzo: prezzo({ totale: 25.5 }) },
          { descrizione: "Riga B", quantita: 1, prezzo: prezzo({ totale: 10 }) },
        ],
      }),
    );

    expect(html).toContain("€35.50");
  });

  it("renderizza 'da verificare' per una riga senza prezzo, senza inventare importi", () => {
    const html = renderQuotePdfHtml(
      input({ righe: [{ descrizione: "pezzo sconosciuto", quantita: 1 }] }),
    );

    expect(html).toContain("pezzo sconosciuto");
    expect(html).toContain("da verificare");
  });

  it("include le condizioni generali e la validità in giorni", () => {
    const html = renderQuotePdfHtml(input({ validitaGiorni: 15 }));

    expect(html).toContain("15 giorni");
  });
});
