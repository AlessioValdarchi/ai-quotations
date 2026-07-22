import { describe, it, expect } from "vitest";
import { labeledTestEmails, type EmailClass } from "./test-emails.js";
import { QUOTE_CLASSES } from "./types.js";

const ALL_CLASSES: EmailClass[] = [
  "preventivo_macchina",
  "preventivo_ricambio",
  "permuta",
  "richiesta_documentale",
  "amministrativa",
  "spam",
];

describe("labeledTestEmails (T2.2 synthetic corpus)", () => {
  it("has at least 12 emails, per il criterio di completamento del piano", () => {
    expect(labeledTestEmails.length).toBeGreaterThanOrEqual(12);
  });

  it("has unique ids", () => {
    const ids = labeledTestEmails.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("covers all 6 classes at least once", () => {
    const covered = new Set(labeledTestEmails.map((e) => e.expectedClass));
    for (const c of ALL_CLASSES) {
      expect(covered.has(c)).toBe(true);
    }
  });

  it("every email has a non-empty subject and body", () => {
    for (const e of labeledTestEmails) {
      expect(e.subject.length).toBeGreaterThan(0);
      expect(e.body.length).toBeGreaterThan(0);
    }
  });

  it("has expectedExtraction (T2.3) on quote-class emails only, with at least one prodotto", () => {
    for (const e of labeledTestEmails) {
      if (QUOTE_CLASSES.includes(e.expectedClass)) {
        expect(e.expectedExtraction).toBeDefined();
        expect(e.expectedExtraction!.prodotti.length).toBeGreaterThan(0);
      } else {
        expect(e.expectedExtraction).toBeUndefined();
      }
    }
  });
});
