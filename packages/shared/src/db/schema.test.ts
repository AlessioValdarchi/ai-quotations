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

  it("enables the pgvector extension and adds a 384-dim embedding column with HNSW cosine index on prodotti (T3.1)", () => {
    expect(sql).toContain('CREATE EXTENSION IF NOT EXISTS "vector"');
    expect(sql).toContain('ALTER TABLE "prodotti" ADD COLUMN "embedding" vector(384)');
    expect(sql).toContain(
      'CREATE INDEX IF NOT EXISTS "prodotti_embedding_idx" ON "prodotti" USING hnsw ("embedding" vector_cosine_ops)',
    );
  });

  it("enforces unique assignment per utente/casella (base RBAC T5.1)", () => {
    expect(sql).toContain(
      'CONSTRAINT "assegnazioni_utente_casella_unique" UNIQUE("utente_id","casella_id")',
    );
  });

  it("adds password_hash to utenti and the viewer role value (T5.1 auth)", () => {
    expect(sql).toContain('ALTER TABLE "utenti" ADD COLUMN "password_hash" text');
    expect(sql).toContain("ADD VALUE 'viewer'");
  });

  it("adds draft reference columns to preventivi_generati (T5.3 draft lifecycle)", () => {
    expect(sql).toContain('ALTER TABLE "preventivi_generati" ADD COLUMN "draft_uid" varchar(128)');
    expect(sql).toContain('ALTER TABLE "preventivi_generati" ADD COLUMN "draft_folder" varchar(256)');
  });

  it("creates righe_preventivo and audit_log tables (T5.3)", () => {
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "righe_preventivo"');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "audit_log"');
    expect(sql).toContain('"da_verificare" boolean DEFAULT false NOT NULL');
    expect(sql).toContain(
      'FOREIGN KEY ("preventivo_id") REFERENCES "public"."preventivi_generati"("id")',
    );
  });

  it("adds SMTP/send + status columns to caselle_email (T5.2/T5.6)", () => {
    expect(sql).toContain(
      `ALTER TABLE "caselle_email" ADD COLUMN "cartella_inviati" varchar(256) DEFAULT 'Sent' NOT NULL`,
    );
    expect(sql).toContain('ADD COLUMN "smtp_host" varchar(256)');
    expect(sql).toContain('ADD COLUMN "smtp_port" integer');
    expect(sql).toContain('ADD COLUMN "smtp_secure" boolean DEFAULT true NOT NULL');
    expect(sql).toContain('ADD COLUMN "smtp_user" varchar(256)');
    expect(sql).toContain('ADD COLUMN "credenziali_invio_cifrate" text');
    expect(sql).toContain('ADD COLUMN "ultimo_errore" text');
    expect(sql).toContain('ADD COLUMN "ultimo_poll_at" timestamp with time zone');
  });
});
