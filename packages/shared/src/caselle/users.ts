import { z } from "zod";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { utenti } from "../db/schema.js";
import { hashPassword } from "../auth/password.js";

export const RuoloSchema = z.enum(["admin", "operatore", "viewer"]);

export const UtenteCreateSchema = z.object({
  nome: z.string().min(1),
  email: z.string().email().transform((e) => e.toLowerCase()),
  ruolo: RuoloSchema,
  password: z.string().min(6),
});

export type UtenteCreate = z.infer<typeof UtenteCreateSchema>;

// Costruisce la riga da inserire con password hashata (mai in chiaro nel DB). Puro (testabile).
export async function buildUtenteInsert(input: UtenteCreate) {
  return {
    nome: input.nome,
    email: input.email,
    ruolo: input.ruolo,
    passwordHash: await hashPassword(input.password),
  };
}

export async function createUtente(db: Db, input: unknown): Promise<number> {
  const parsed = UtenteCreateSchema.parse(input);
  const [row] = await db
    .insert(utenti)
    .values(await buildUtenteInsert(parsed))
    .returning({ id: utenti.id });
  return row.id;
}

export async function updateRuoloUtente(
  db: Db,
  id: number,
  ruolo: unknown,
): Promise<void> {
  const r = RuoloSchema.parse(ruolo);
  await db.update(utenti).set({ ruolo: r }).where(eq(utenti.id, id));
}

export async function deleteUtente(db: Db, id: number): Promise<void> {
  await db.delete(utenti).where(eq(utenti.id, id));
}
