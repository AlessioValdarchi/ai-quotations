import { describe, it, expect } from "vitest";
import { ClassificationResultSchema, EmailClassSchema, QUOTE_CLASSES } from "./types.js";

describe("classifier Zod schemas", () => {
  it("ClassificationResultSchema validates a well-formed result", () => {
    const result = ClassificationResultSchema.parse({
      class: "preventivo_macchina",
      confidence: 0.9,
    });
    expect(result.class).toBe("preventivo_macchina");
  });

  it("EmailClassSchema rejects a value outside the 6 classes", () => {
    expect(() => EmailClassSchema.parse("non_esiste")).toThrow();
  });

  it("ClassificationResultSchema rejects confidence outside 0-1", () => {
    expect(() =>
      ClassificationResultSchema.parse({ class: "spam", confidence: 1.5 }),
    ).toThrow();
  });

  it("QUOTE_CLASSES contains exactly the 3 quote-generating classes", () => {
    expect(new Set(QUOTE_CLASSES)).toEqual(
      new Set(["preventivo_macchina", "preventivo_ricambio", "permuta"]),
    );
  });
});
