import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { eq } from "drizzle-orm";
import * as schema from "../db/schema.js";
import { clienti, prodotti, storicoPreventivi } from "../db/schema.js";
import { calculateLinePrice } from "./calculate-price.js";

// Verifica dal vivo (tradizione del progetto, vedi T3.1/T3.2): NON un'asserzione pass/fail
// sugli importi storici — per decisione esplicita con l'utente, storico_preventivi è dato di
// sfondo scritto a mano (T0.3), non calcolato da una formula, quindi divergenze sono attese
// e documentate qui per visibilità, non trattate come regressione fallita.
const connectionString =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/ai_quotations";

const pool = new Pool({ connectionString });
const db = drizzle({ client: pool, schema });

const righe = await db
  .select({
    numeroPreventivo: storicoPreventivi.numeroPreventivo,
    codice: prodotti.codice,
    tipo: prodotti.tipo,
    prezzoListino: prodotti.prezzoListino,
    quantita: storicoPreventivi.quantita,
    prezzoUnitarioStorico: storicoPreventivi.prezzoUnitario,
    scontoCliente: clienti.scontoPercentuale,
  })
  .from(storicoPreventivi)
  .innerJoin(prodotti, eq(prodotti.id, storicoPreventivi.prodottoId))
  .innerJoin(clienti, eq(clienti.id, storicoPreventivi.clienteId));

for (const riga of righe) {
  const breakdown = calculateLinePrice(
    { id: 0, tipo: riga.tipo, prezzoListino: Number(riga.prezzoListino) },
    Number(riga.quantita),
    Number(riga.scontoCliente),
  );
  const invariato = breakdown.prezzoUnitarioNetto === Number(riga.prezzoUnitarioStorico);
  console.log(
    `[${invariato ? "==" : "!="}] ${riga.numeroPreventivo} ${riga.codice}: storico=${riga.prezzoUnitarioStorico} nuovo=${breakdown.prezzoUnitarioNetto} (sconto applicato ${breakdown.scontoApplicato}%)`,
  );
}

console.log(`\n${righe.length} righe storico_preventivi elaborate senza errori dal motore.`);

await pool.end();
