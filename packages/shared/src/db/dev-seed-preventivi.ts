import { drizzle } from "drizzle-orm/node-postgres";
import { eq, inArray } from "drizzle-orm";
import { Pool } from "pg";
import { caselleEmail, prodotti, emailRicevute, preventiviGenerati, righePreventivo } from "./schema.js";
import { calculatePriceForProduct } from "../pricing/quote-engine.js";

// DEV-ONLY (T5.3): popola 2 email + preventivi + righe per avere contenuto in dashboard.
// Idempotente: salta se il message-id marcatore esiste già. Prezzi SEMPRE dal motore T3.3.
const connectionString =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/ai_quotations";
const pool = new Pool({ connectionString });
const db = drizzle(pool, { schema: { caselleEmail, prodotti, emailRicevute, preventiviGenerati, righePreventivo } });

async function main() {
  const [casella] = await db
    .select({ id: caselleEmail.id })
    .from(caselleEmail)
    .where(eq(caselleEmail.nome, "Preventivi Macchine"))
    .limit(1);
  if (!casella) {
    console.error('Casella "Preventivi Macchine" assente — esegui il seed (T0.3).');
    process.exit(1);
  }

  const marker = "<dev-seed-preventivi-1>";
  const existing = await db
    .select({ id: emailRicevute.id })
    .from(emailRicevute)
    .where(eq(emailRicevute.messageId, marker))
    .limit(1);
  if (existing.length > 0) {
    console.log("Mini-seed preventivi già presente, skip.");
    await pool.end();
    return;
  }

  const prods = await db
    .select({ id: prodotti.id, codice: prodotti.codice })
    .from(prodotti)
    .where(inArray(prodotti.codice, ["MS-001", "CT-001"]));
  const idByCodice = new Map(prods.map((p) => [p.codice, p.id]));

  // Email 1: preventivo pulito (bozza, tutto prezzato)
  const [e1] = await db
    .insert(emailRicevute)
    .values({
      casellaId: casella.id,
      messageId: marker,
      mittente: "rossi.mario@example-test.it",
      oggetto: "Richiesta preventivo motosega Stihl MS 170",
      corpo: "Buongiorno, vorrei un preventivo per una motosega Stihl MS 170. Grazie.",
      dataRicezione: new Date(),
      classificazione: "preventivo_macchina",
      stato: "elaborato",
    })
    .returning({ id: emailRicevute.id });

  const priceMs = await calculatePriceForProduct(db, {
    prodottoId: idByCodice.get("MS-001")!,
    quantita: 1,
  });
  const [p1] = await db
    .insert(preventiviGenerati)
    .values({ emailId: e1.id, stato: "bozza", totale: priceMs ? String(priceMs.imponibile) : null })
    .returning({ id: preventiviGenerati.id });
  await db.insert(righePreventivo).values({
    preventivoId: p1.id,
    prodottoId: idByCodice.get("MS-001")!,
    descrizione: "Motosega Stihl MS 170",
    quantita: "1",
    prezzoUnitario: priceMs ? String(priceMs.prezzoUnitarioNetto) : null,
    imponibile: priceMs ? String(priceMs.imponibile) : null,
    daVerificare: false,
  });

  // Email 2: con riga da verificare (escalation)
  const [e2] = await db
    .insert(emailRicevute)
    .values({
      casellaId: casella.id,
      messageId: "<dev-seed-preventivi-2>",
      mittente: "acquisti@sanmartino-coop-test.it",
      oggetto: "Preventivo catena + barra 40cm",
      corpo: "Ci serve una catena CT-001 e una barra da 40cm (non so il codice).",
      dataRicezione: new Date(),
      classificazione: "preventivo_ricambio",
      stato: "escalation",
    })
    .returning({ id: emailRicevute.id });

  const priceCt = await calculatePriceForProduct(db, {
    prodottoId: idByCodice.get("CT-001")!,
    quantita: 2,
  });
  const [p2] = await db
    .insert(preventiviGenerati)
    .values({ emailId: e2.id, stato: "bozza", totale: priceCt ? String(priceCt.imponibile) : null })
    .returning({ id: preventiviGenerati.id });
  await db.insert(righePreventivo).values([
    {
      preventivoId: p2.id,
      prodottoId: idByCodice.get("CT-001")!,
      descrizione: "Catena Oregon CT-001",
      quantita: "2",
      prezzoUnitario: priceCt ? String(priceCt.prezzoUnitarioNetto) : null,
      imponibile: priceCt ? String(priceCt.imponibile) : null,
      daVerificare: false,
    },
    {
      preventivoId: p2.id,
      prodottoId: null,
      descrizione: "Barra guida 40cm (codice non fornito)",
      quantita: "1",
      prezzoUnitario: null,
      imponibile: null,
      daVerificare: true,
      motivoVerifica: "Prodotto non identificato",
    },
  ]);

  console.log(`Mini-seed preventivi creato: email ${e1.id}, ${e2.id}; preventivi ${p1.id}, ${p2.id}.`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
