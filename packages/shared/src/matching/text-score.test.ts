import { describe, it, expect } from "vitest";
import { textScore } from "./text-score.js";

describe("textScore", () => {
  it("returns 1 when every query token is found in the candidate", () => {
    expect(textScore("Same Dorado3 90 CVT", "Same Dorado3 90 CVT")).toBe(1);
  });

  it("returns a partial score when only some query tokens match", () => {
    // query tokens: stihl, ms, 291 -> solo stihl+ms trovati nel candidato (2/3)
    const score = textScore("Stihl MS 291", "Stihl MS 170 Motosega professionale, barra 45cm");
    expect(score).toBeCloseTo(2 / 3, 5);
  });

  it("returns 0 when there is no token overlap", () => {
    expect(textScore("Honda HRX 476C", "Same Dorado3 90 CVT trattore frutteto")).toBe(0);
  });

  it("is case- and punctuation-insensitive", () => {
    expect(textScore("stihl ms-250", "Stihl, MS 250 catena!")).toBe(1);
  });

  it("returns 0 for an empty query instead of NaN", () => {
    expect(textScore("", "Stihl MS 250")).toBe(0);
  });
});
