import { eq, inArray, sql, type SQL, type AnyColumn } from "drizzle-orm";
import type { Db } from "@ai-quotations/shared/db";
import { assegnazioniCaselle } from "@ai-quotations/shared/db";
import type { Ruolo } from "./roles";

export type SessionUser = { id: number; ruolo: Ruolo };

export class ForbiddenError extends Error {
  constructor(message = "Accesso negato") {
    super(message);
    this.name = "ForbiddenError";
  }
}

// Caselle visibili all'utente. admin => null = "tutte, nessuna restrizione"; operatore/viewer
// => solo gli id assegnati (join assegnazioni_caselle). Unico punto che decide la visibilità
// (regola d'oro 3): le viste NON devono ricalcolarla per conto proprio.
export async function visibleCasellaIds(
  db: Db,
  user: SessionUser,
): Promise<number[] | null> {
  if (user.ruolo === "admin") return null;
  const rows = await db
    .select({ casellaId: assegnazioniCaselle.casellaId })
    .from(assegnazioniCaselle)
    .where(eq(assegnazioniCaselle.utenteId, user.id));
  return rows.map((r) => r.casellaId);
}

// Filtro WHERE da iniettare in OGNI query su email/preventivi. Passa qui l'output di
// visibleCasellaIds e la colonna casella_id della tabella:
//   .where(and(<altri filtri>, casellaScopeFilter(ids, tabella.casellaId)))
// - null (admin)  => undefined: and() lo scarta, nessuna restrizione.
// - [] (operatore senza caselle) => sql`false`: fail closed, non vede NULLA (mai tutto).
// - [id...]       => casella_id IN (...).
export function casellaScopeFilter(
  casellaIds: number[] | null,
  column: AnyColumn,
): SQL | undefined {
  if (casellaIds === null) return undefined;
  if (casellaIds.length === 0) return sql`false`;
  return inArray(column, casellaIds);
}

export function isAdmin(user: SessionUser | null | undefined): boolean {
  return user?.ruolo === "admin";
}

// Guard server-side per le API di configurazione (admin-only). Lancia ForbiddenError:
// la route la traduce in 403. Verifica il ruolo, non nasconde solo la UI.
export function requireAdmin(
  user: SessionUser | null | undefined,
): asserts user is SessionUser {
  if (!isAdmin(user)) throw new ForbiddenError();
}
