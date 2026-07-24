import { eq } from "drizzle-orm";
import type { Db } from "@ai-quotations/shared/db";
import { utenti } from "@ai-quotations/shared/db";
import { verifyPassword } from "@ai-quotations/shared/auth";
import type { Ruolo } from "./roles";

export type AuthenticatedUser = {
  id: number;
  nome: string;
  email: string;
  ruolo: Ruolo;
};

// Autenticazione credenziali per Auth.js (authorize). Verifica la password con scrypt
// (auth/password.ts). Fail closed: utente assente o senza password_hash → null, mai un login.
// Non restituisce mai l'hash al chiamante.
export async function authenticateUser(
  db: Db,
  email: string,
  password: string,
): Promise<AuthenticatedUser | null> {
  const normalized = email.trim().toLowerCase();
  const rows = await db
    .select({
      id: utenti.id,
      nome: utenti.nome,
      email: utenti.email,
      ruolo: utenti.ruolo,
      passwordHash: utenti.passwordHash,
    })
    .from(utenti)
    .where(eq(utenti.email, normalized))
    .limit(1);

  const user = rows[0];
  if (!user || !user.passwordHash) return null;
  if (!(await verifyPassword(password, user.passwordHash))) return null;
  return { id: user.id, nome: user.nome, email: user.email, ruolo: user.ruolo };
}
