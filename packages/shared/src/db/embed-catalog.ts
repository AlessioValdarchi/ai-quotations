import { drizzle } from "drizzle-orm/node-postgres";
import { eq, isNull } from "drizzle-orm";
import { Pool } from "pg";
import { prodotti } from "./schema.js";
import { embedPassages } from "../embeddings/embed.js";

const connectionString =
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/ai_quotations";

const pool = new Pool({ connectionString });
const db = drizzle(pool);

async function main() {
  const rows = await db
    .select({
      id: prodotti.id,
      marca: prodotti.marca,
      modello: prodotti.modello,
      descrizione: prodotti.descrizione,
    })
    .from(prodotti)
    .where(isNull(prodotti.embedding));

  if (rows.length === 0) {
    console.log("Nessun prodotto da indicizzare (già tutti embeddati).");
    await pool.end();
    return;
  }

  const texts = rows.map((r) => [r.marca, r.modello, r.descrizione].filter(Boolean).join(" "));
  const vectors = await embedPassages(texts);

  for (let i = 0; i < rows.length; i++) {
    await db.update(prodotti).set({ embedding: vectors[i] }).where(eq(prodotti.id, rows[i].id));
  }

  console.log(`Indicizzati ${rows.length} prodotti.`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
