import { describe, it, expect } from "vitest";
import {
  macchine,
  ricambi,
  compatibilitaSeed,
  clientiSeed,
  storicoSeed,
  utentiSeed,
  caselleSeed,
} from "./seed-data.js";

describe("seed data (T0.3)", () => {
  it("has ~30 macchine and ~80 ricambi", () => {
    expect(macchine.length).toBe(30);
    expect(ricambi.length).toBe(80);
  });

  it("has no duplicate codice across prodotti", () => {
    const codici = [...macchine, ...ricambi].map((p) => p.codice);
    expect(new Set(codici).size).toBe(codici.length);
  });

  it("compatibilita references only existing codice", () => {
    const codici = new Set([...macchine, ...ricambi].map((p) => p.codice));
    for (const c of compatibilitaSeed) {
      expect(codici.has(c.ricambio)).toBe(true);
      expect(codici.has(c.macchina)).toBe(true);
    }
  });

  it("every ricambio in compatibilita is actually tipo=ricambio and every macchina is tipo=macchina", () => {
    const tipoByCodice = new Map(
      [...macchine, ...ricambi].map((p) => [p.codice, p.tipo]),
    );
    for (const c of compatibilitaSeed) {
      expect(tipoByCodice.get(c.ricambio)).toBe("ricambio");
      expect(tipoByCodice.get(c.macchina)).toBe("macchina");
    }
  });

  it("has 10 clienti", () => {
    expect(clientiSeed.length).toBe(10);
  });

  it("has 20 righe storico_preventivi referencing existing clienti and prodotti", () => {
    expect(storicoSeed.length).toBe(20);
    const codici = new Set([...macchine, ...ricambi].map((p) => p.codice));
    const nomiClienti = new Set(clientiSeed.map((c) => c.ragioneSociale));
    for (const s of storicoSeed) {
      expect(codici.has(s.codice)).toBe(true);
      expect(nomiClienti.has(s.cliente)).toBe(true);
    }
  });

  it("has exactly 1 admin and 1 operatore", () => {
    expect(utentiSeed.length).toBe(2);
    expect(utentiSeed.filter((u) => u.ruolo === "admin").length).toBe(1);
    expect(utentiSeed.filter((u) => u.ruolo === "operatore").length).toBe(1);
  });

  it("has caselle_email with lookback_days = 2 (regola d'oro 6)", () => {
    expect(caselleSeed.length).toBeGreaterThanOrEqual(2);
    for (const c of caselleSeed) {
      expect(c.lookbackDays).toBe(2);
    }
  });
});
