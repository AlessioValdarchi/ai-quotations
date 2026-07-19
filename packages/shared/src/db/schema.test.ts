import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(here, "../../drizzle");

function readAllMigrationsSql(): string {
  const files = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql"));
  return files.map((f) => readFileSync(join(migrationsDir, f), "utf-8")).join("\n");
}

describe("drizzle schema migrations", () => {
  const sql = readAllMigrationsSql();

  it("creates all core business tables", () => {
    for (const table of [
      "prodotti",
      "compatibilita",
      "clienti",
      "storico_preventivi",
      "email_ricevute",
      "preventivi_generati",
      "permute",
    ]) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS "${table}"`);
    }
  });

  it("creates all RBAC tables", () => {
    for (const table of ["utenti", "caselle_email", "assegnazioni_caselle"]) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS "${table}"`);
    }
  });

  it("enforces foreign keys between compatibilita and prodotti (regola matching ricambi)", () => {
    expect(sql).toContain(
      'FOREIGN KEY ("ricambio_id") REFERENCES "public"."prodotti"("id")',
    );
    expect(sql).toContain(
      'FOREIGN KEY ("macchina_id") REFERENCES "public"."prodotti"("id")',
    );
  });

  it("enforces unique message_id per casella on email_ricevute (dedup T1.4)", () => {
    expect(sql).toContain(
      'CONSTRAINT "email_ricevute_casella_message_unique" UNIQUE("casella_id","message_id")',
    );
  });

  it("defaults lookback_days to 2 on caselle_email (regola d'oro 6)", () => {
    expect(sql).toContain('"lookback_days" integer DEFAULT 2 NOT NULL');
  });

  it("enforces unique assignment per utente/casella (base RBAC T5.1)", () => {
    expect(sql).toContain(
      'CONSTRAINT "assegnazioni_utente_casella_unique" UNIQUE("utente_id","casella_id")',
    );
  });
});
