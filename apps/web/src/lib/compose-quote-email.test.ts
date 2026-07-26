import { describe, it, expect } from "vitest";
import {
  buildQuoteEmail,
  DEFAULT_CORPO_RISPOSTA,
  type RigaInput,
  type PreventivoMeta,
} from "./compose-quote-email";

const meta: PreventivoMeta = {
  id: 4,
  createdAt: new Date("2026-07-23T10:00:00Z"),
  totale: "279.38",
  mittente: "rossi.mario@example-test.it",
};

const righe: RigaInput[] = [
  {
    prodottoId: 1,
    descrizione: "Stihl MS 170 (MS-001)",
    quantita: "1",
    prezzoUnitario: "229.00",
    scontoPercentuale: "0",
    imponibile: "229.00",
  },
  {
    prodottoId: 2,
    descrizione: "Catena 40cm (CT-002)",
    quantita: "2",
    prezzoUnitario: "18.50",
    scontoPercentuale: "5",
    imponibile: "37.00",
  },
];

describe("buildQuoteEmail (composizione deterministica da DB)", () => {
  it("numera il preventivo <anno>-<id 3 cifre> e usa lo stesso subject/nome PDF", () => {
    const c = buildQuoteEmail(meta, righe);
    expect(c.numeroPreventivo).toBe("2026-004");
    expect(c.subject).toBe("Preventivo 2026-004");
    expect(c.pdfFilename).toBe("2026-004.pdf");
  });

  it("invia al mittente originale dell'email", () => {
    expect(buildQuoteEmail(meta, righe).to).toBe("rossi.mario@example-test.it");
  });

  it("il corpo elenca le righe con importi dal DB e il totale", () => {
    const { text } = buildQuoteEmail(meta, righe);
    expect(text).toContain("Stihl MS 170 (MS-001) x1: € 229.00");
    expect(text).toContain("Catena 40cm (CT-002) x2: € 37.00");
    expect(text).toContain("Totale: € 279.38");
  });

  it("una riga senza importo compare come 'da verificare', mai un numero inventato", () => {
    const conIrrisolta: RigaInput[] = [
      { prodottoId: null, descrizione: "Ricambio ignoto", quantita: "1", prezzoUnitario: null, scontoPercentuale: "0", imponibile: null },
    ];
    const { text, pdfLines } = buildQuoteEmail({ ...meta, totale: null }, conIrrisolta);
    expect(text).toContain("Ricambio ignoto x1: da verificare");
    expect(text).toContain("Totale: € —");
    expect(pdfLines[0].prezzo).toBeUndefined();
  });

  it("usa il template default quando corpoProsa è null/vuoto", () => {
    expect(buildQuoteEmail(meta, righe, null).text.startsWith(DEFAULT_CORPO_RISPOSTA)).toBe(true);
    expect(buildQuoteEmail(meta, righe, "   ").text.startsWith(DEFAULT_CORPO_RISPOSTA)).toBe(true);
  });

  it("usa la prosa editabile dell'operatore ma tiene righe+totale dal DB (regola d'oro 1)", () => {
    const prosa = "Gentile Rossi,\nle confermo la disponibilità.\nA presto.";
    const { text } = buildQuoteEmail(meta, righe, prosa);
    expect(text.startsWith(prosa)).toBe(true);
    // I prezzi restano quelli del DB, appesi dopo la prosa, non digitati nella prosa.
    expect(text).toContain("Stihl MS 170 (MS-001) x1: € 229.00");
    expect(text).toContain("Totale: € 279.38");
    // La prosa dell'operatore non contiene numeri di prezzo.
    expect(prosa).not.toContain("229");
  });

  it("le righe PDF riflettono imponibile/netto dal DB (incluso lo sconto manuale)", () => {
    const { pdfLines } = buildQuoteEmail(meta, righe);
    expect(pdfLines).toHaveLength(2);
    expect(pdfLines[1].descrizione).toBe("Catena 40cm (CT-002)");
    expect(pdfLines[1].quantita).toBe(2);
    expect(pdfLines[1].prezzo?.imponibile).toBe(37);
    expect(pdfLines[1].prezzo?.scontoApplicato).toBe(5);
  });
});
