import { describe, it, expect } from "vitest";
import { ExtractedEmailDataSchema, ExtractedProductLineSchema } from "./types.js";

describe("extraction Zod schemas", () => {
  it("ExtractedProductLineSchema defaults quantita to 1", () => {
    const result = ExtractedProductLineSchema.parse({ descrizioneLibera: "lama rasaerba" });
    expect(result.quantita).toBe(1);
  });

  it("ExtractedEmailDataSchema defaults an omitted urgente to false", () => {
    expect(ExtractedEmailDataSchema.parse({ prodotti: [] }).urgente).toBe(false);
    expect(ExtractedEmailDataSchema.parse({ prodotti: [], urgente: true }).urgente).toBe(true);
    expect(() => ExtractedEmailDataSchema.parse({ prodotti: [], urgente: "false" })).toThrow();
    expect(() => ExtractedEmailDataSchema.parse({})).toThrow();
  });

  it("ExtractedEmailDataSchema normalizes explicit null optional fields to undefined (Groq returns null, not omission)", () => {
    const result = ExtractedEmailDataSchema.parse({
      prodotti: [{ marca: null, modello: "MS 291", descrizioneLibera: "motosega", quantita: 1 }],
      clienteNome: null,
      urgente: false,
      riferimentoOrdinePassato: null,
      usato: null,
    });
    expect(result.clienteNome).toBeUndefined();
    expect(result.riferimentoOrdinePassato).toBeUndefined();
    expect(result.usato).toBeUndefined();
    expect(result.prodotti[0].marca).toBeUndefined();
  });

  it("ExtractedEmailDataSchema validates a full payload with usato", () => {
    const result = ExtractedEmailDataSchema.parse({
      prodotti: [{ marca: "Same", modello: "Explorer3 100", descrizioneLibera: "trattore usato" }],
      urgente: false,
      usato: { marca: "Same", modello: "Explorer3 100", oreLavoro: 3000 },
    });
    expect(result.usato?.oreLavoro).toBe(3000);
  });
});
