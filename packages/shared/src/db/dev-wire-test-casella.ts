// Script DEV-ONLY: collega la casella seed "Preventivi Macchine" a una mailbox IMAP reale
// per test locali (T1.4). Credenziali lette solo da env, mai stampate, mai hardcoded.
// NON è il flusso di produzione (dashboard admin + cifratura reale arrivano in T5.x).
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import { encryptCredential } from "../crypto/index.js";
import { caselleEmail } from "./schema.js";

const email = process.env.GMAIL_TEST_EMAIL;
const appPassword = process.env.GMAIL_TEST_APP_PASSWORD;

if (!email || !appPassword) {
  console.error("Impostare GMAIL_TEST_EMAIL e GMAIL_TEST_APP_PASSWORD in .env");
  process.exit(1);
}

if (!process.env.CREDENTIALS_ENCRYPTION_KEY) {
  console.error("Impostare CREDENTIALS_ENCRYPTION_KEY in .env (openssl rand -base64 32)");
  process.exit(1);
}

const connectionString =
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/ai_quotations";

const pool = new Pool({ connectionString });
const db = drizzle(pool);

const [updated] = await db
  .update(caselleEmail)
  .set({
    indirizzo: email,
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    credenzialiCifrate: encryptCredential(appPassword),
    cartellaDrafts: "[Gmail]/Bozze",
  })
  .where(eq(caselleEmail.nome, "Preventivi Macchine"))
  .returning({ id: caselleEmail.id, nome: caselleEmail.nome });

if (!updated) {
  console.error('Casella "Preventivi Macchine" non trovata — esegui prima il seed (T0.3).');
  process.exit(1);
}

console.log(`Casella "${updated.nome}" (id ${updated.id}) collegata alla mailbox di test.`);
await pool.end();
