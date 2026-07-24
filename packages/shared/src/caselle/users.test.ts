import { describe, it, expect, vi, beforeAll } from "vitest";
import { verifyPassword } from "../auth/password.js";
import { UtenteCreateSchema, buildUtenteInsert } from "./users.js";

beforeAll(() => {
  process.env.CREDENTIALS_ENCRYPTION_KEY ??= Buffer.alloc(32, 3).toString("base64");
});

describe("UtenteCreateSchema", () => {
  it("rifiuta email non valida e password corta", () => {
    expect(() => UtenteCreateSchema.parse({ nome: "A", email: "x", ruolo: "operatore", password: "123456" })).toThrow();
    expect(() => UtenteCreateSchema.parse({ nome: "A", email: "a@b.it", ruolo: "operatore", password: "123" })).toThrow();
  });
  it("accetta un input valido e normalizza email lowercase", () => {
    const p = UtenteCreateSchema.parse({ nome: "A", email: "Mario@Rossi.IT", ruolo: "operatore", password: "segreta1" });
    expect(p.email).toBe("mario@rossi.it");
  });
});

describe("buildUtenteInsert (hash password, mai in chiaro)", () => {
  it("hasha la password e verifica", async () => {
    const row = await buildUtenteInsert(
      UtenteCreateSchema.parse({ nome: "Op", email: "op@x.it", ruolo: "operatore", password: "segreta1" }),
    );
    expect(row.passwordHash).not.toContain("segreta1");
    expect(await verifyPassword("segreta1", row.passwordHash)).toBe(true);
    expect(row.email).toBe("op@x.it");
    expect(row.ruolo).toBe("operatore");
  });
});
