import { describe, it, expect } from "vitest";
import { evaluateEscalation } from "./evaluate-escalation.js";
import type { EscalationInput, LineOutcome } from "./types.js";

function match(score: number): LineOutcome["match"] {
  return {
    prodotto: { id: 1, codice: "FA-005", marca: "Stihl", modello: "MS 170", descrizione: null },
    score,
    signals: { exactCode: false, textScore: score, semanticScore: score },
  };
}

function prezzo(): LineOutcome["prezzo"] {
  return {
    prodottoId: 1,
    quantita: 1,
    prezzoListinoUnitario: 100,
    scontoClienteRichiesto: 0,
    scontoApplicato: 0,
    prezzoUnitarioNetto: 100,
    imponibile: 100,
    iva: 22,
    totale: 122,
  };
}

function riga(overrides: Partial<LineOutcome> = {}): LineOutcome {
  return { descrizioneLibera: "filtro aria", match: match(0.9), prezzo: prezzo(), ...overrides };
}

function input(overrides: Partial<EscalationInput> = {}): EscalationInput {
  return { classe: "preventivo_ricambio", classificationConfidence: 0.9, righe: [riga()], ...overrides };
}

describe("evaluateEscalation", () => {
  it("non fa escalation su un caso pulito (classificazione e match sicuri, prezzo trovato)", () => {
    const result = evaluateEscalation(input());

    expect(result.escalation).toBe(false);
    expect(result.motivi).toEqual([]);
  });

  it("fa sempre escalation per le permute, anche con confidenza alta", () => {
    const result = evaluateEscalation(input({ classe: "permuta", righe: [] }));

    expect(result.escalation).toBe(true);
    expect(result.motivi).toContain("Permuta: valutazione dell'usato sempre umana");
  });

  it("fa sempre escalation quando una riga non ha un prodotto identificato (nessun match)", () => {
    const result = evaluateEscalation(input({ righe: [riga({ match: undefined })] }));

    expect(result.escalation).toBe(true);
    expect(result.motivi).toContain("Prodotto non identificato: filtro aria");
  });

  it("fa sempre escalation quando una riga non ha un prezzo (prodotto sconosciuto/non attivo)", () => {
    const result = evaluateEscalation(input({ righe: [riga({ prezzo: undefined })] }));

    expect(result.escalation).toBe(true);
    expect(result.motivi).toContain("Prodotto non identificato: filtro aria");
  });

  it("fa escalation se la confidenza di classificazione è sotto soglia", () => {
    const result = evaluateEscalation(input({ classificationConfidence: 0.3 }));

    expect(result.escalation).toBe(true);
    expect(result.motivi).toContain("Bassa confidenza di classificazione (0.3)");
  });

  it("fa escalation se lo score di match di una riga è sotto soglia", () => {
    const result = evaluateEscalation(input({ righe: [riga({ match: match(0.1) })] }));

    expect(result.escalation).toBe(true);
    expect(result.motivi).toContain("Bassa confidenza di match per: filtro aria (0.1)");
  });

  it("accumula più motivi quando più condizioni scattano insieme", () => {
    const result = evaluateEscalation(
      input({ classificationConfidence: 0.2, righe: [riga({ match: undefined })] }),
    );

    expect(result.escalation).toBe(true);
    expect(result.motivi).toHaveLength(2);
  });
});
