import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { Pool } from "pg";
import { hashPassword } from "../auth/password.js";
import {
  prodotti,
  compatibilita,
  clienti,
  storicoPreventivi,
  utenti,
  caselleEmail,
  assegnazioniCaselle,
} from "./schema.js";
import {
  macchine,
  ricambi,
  compatibilitaSeed,
  clientiSeed,
  storicoSeed,
  utentiSeed,
  caselleSeed,
} from "./seed-data.js";

const connectionString =
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/ai_quotations";

const pool = new Pool({ connectionString });
const db = drizzle(pool);

async function main() {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(clienti);

  if (count > 0) {
    console.log("Seed già presente (clienti non vuoto), skip.");
    await pool.end();
    return;
  }

  const prodottiRows = await db
    .insert(prodotti)
    .values([...macchine, ...ricambi])
    .returning({ id: prodotti.id, codice: prodotti.codice });
  const idByCodice = new Map(prodottiRows.map((r) => [r.codice, r.id]));

  await db.insert(compatibilita).values(
    compatibilitaSeed.map((c) => ({
      ricambioId: idByCodice.get(c.ricambio)!,
      macchinaId: idByCodice.get(c.macchina)!,
    })),
  );

  const clientiRows = await db
    .insert(clienti)
    .values(clientiSeed)
    .returning({ id: clienti.id, ragioneSociale: clienti.ragioneSociale });
  const clienteIdByNome = new Map(clientiRows.map((r) => [r.ragioneSociale, r.id]));

  await db.insert(storicoPreventivi).values(
    storicoSeed.map((s) => ({
      numeroPreventivo: s.numeroPreventivo,
      clienteId: clienteIdByNome.get(s.cliente)!,
      prodottoId: idByCodice.get(s.codice)!,
      quantita: s.quantita,
      prezzoUnitario: s.prezzoUnitario,
      scontoPercentuale: s.scontoPercentuale ?? "0",
      data: new Date(s.data),
    })),
  );

  const utentiValues = await Promise.all(
    utentiSeed.map(async (u) => ({
      nome: u.nome,
      email: u.email,
      ruolo: u.ruolo,
      passwordHash: await hashPassword(u.password),
    })),
  );
  const utentiRows = await db
    .insert(utenti)
    .values(utentiValues)
    .returning({ id: utenti.id, email: utenti.email });
  const operatore = utentiRows.find((u) => u.email === "operatore@rivenditore-test.it")!;

  const caselleRows = await db
    .insert(caselleEmail)
    .values(caselleSeed)
    .returning({ id: caselleEmail.id, indirizzo: caselleEmail.indirizzo });
  const casellaPreventivi = caselleRows.find(
    (c) => c.indirizzo === "preventivi@rivenditore-test.it",
  )!;

  // Operatore vede solo la casella "Preventivi Macchine" (RBAC, criterio T5.1).
  await db.insert(assegnazioniCaselle).values([
    { utenteId: operatore.id, casellaId: casellaPreventivi.id },
  ]);

  console.log(
    `Seed completato: ${prodottiRows.length} prodotti, ${compatibilitaSeed.length} compatibilità, ` +
      `${clientiRows.length} clienti, ${storicoSeed.length} righe storico, ${utentiRows.length} utenti, ` +
      `${caselleRows.length} caselle, 1 assegnazione.`,
  );

  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
