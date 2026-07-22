import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../db/schema.js";
import { searchCatalog } from "./search.js";

const connectionString =
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/ai_quotations";

const pool = new Pool({ connectionString });
const db = drizzle({ client: pool, schema });

const query = "motosega leggera per potatura";
const results = await searchCatalog(db, query, 5);

console.log(`Ricerca: "${query}"\n`);
for (const r of results) {
  console.log(`[dist=${r.distance.toFixed(4)}] ${r.codice} — ${r.marca} ${r.modello} — ${r.descrizione}`);
}

await pool.end();
