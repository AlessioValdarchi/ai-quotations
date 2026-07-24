import { describe, it, expect } from "vitest";
import { validateSconto, ScontoError } from "./preventivo-actions";

describe("validateSconto (floor + motivazione, regola d'oro 1)", () => {
  it("accetta sconto 0 senza motivazione", () => {
    expect(() => validateSconto(0, undefined)).not.toThrow();
  });
  it("richiede motivazione se sconto > 0", () => {
    expect(() => validateSconto(5, undefined)).toThrow(ScontoError);
    expect(() => validateSconto(5, "   ")).toThrow(ScontoError);
    expect(() => validateSconto(5, "cliente storico")).not.toThrow();
  });
  it("rifiuta sconto oltre il tetto (10%)", () => {
    expect(() => validateSconto(11, "x")).toThrow(ScontoError);
  });
  it("rifiuta sconto negativo", () => {
    expect(() => validateSconto(-1, "x")).toThrow(ScontoError);
  });
});
