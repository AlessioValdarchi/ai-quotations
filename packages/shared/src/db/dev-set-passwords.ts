import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, isNull } from "drizzle-orm";
import { Pool } from "pg";
import { hashPassword } from "../auth/password.js";
import { utenti } from "./schema.js";
import { utentiSeed } from "./seed-data.js";

// Dev-only: imposta password_hash per gli utenti demo già presenti in DB da T0.3 (che sono
// stati inseriti prima che la colonna esistesse). Idempotente: aggiorna solo dove
// password_hash IS NULL, così non sovrascrive una password impostata dopo. Un seed pulito
// (db:seed) le hasha già da solo — questo script serve al DB già popolato. Non è produzione.
const connectionString =
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/ai_quotations";

async function main() {
  const pool = new Pool({ connectionString });
  const db = drizzle(pool);
  let updated = 0;
  for (const u of utentiSeed) {
    const rows = await db
      .update(utenti)
      .set({ passwordHash: await hashPassword(u.password) })
      .where(and(eq(utenti.email, u.email), isNull(utenti.passwordHash)))
      .returning({ email: utenti.email });
    if (rows.length > 0) {
      updated += rows.length;
      console.log(`password impostata per ${u.email}`);
    } else {
      console.log(`skip ${u.email} (già impostata o utente assente)`);
    }
  }
  console.log(`Fatto: ${updated} utenti aggiornati.`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
