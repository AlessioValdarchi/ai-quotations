import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { utenti, assegnazioniCaselle } from "../db/schema.js";

export type UtenteView = {
  id: number;
  nome: string;
  email: string;
  ruolo: (typeof utenti.$inferSelect)["ruolo"];
};

export async function listUtenti(db: Db): Promise<UtenteView[]> {
  return db
    .select({
      id: utenti.id,
      nome: utenti.nome,
      email: utenti.email,
      ruolo: utenti.ruolo,
    })
    .from(utenti)
    .orderBy(utenti.nome);
}

export async function listAssegnazioni(
  db: Db,
): Promise<{ utenteId: number; casellaId: number }[]> {
  return db
    .select({
      utenteId: assegnazioniCaselle.utenteId,
      casellaId: assegnazioniCaselle.casellaId,
    })
    .from(assegnazioniCaselle);
}

// Toggle di una cella della matrice. Effetto immediato sulla visibilità: l'helper RBAC
// (visibleCasellaIds, T5.1) rilegge assegnazioni_caselle a ogni richiesta. Insert idempotente
// (vincolo unique), delete per la coppia.
export async function setAssegnazione(
  db: Db,
  utenteId: number,
  casellaId: number,
  assigned: boolean,
): Promise<void> {
  if (assigned) {
    await db
      .insert(assegnazioniCaselle)
      .values({ utenteId, casellaId })
      .onConflictDoNothing();
  } else {
    await db
      .delete(assegnazioniCaselle)
      .where(
        and(
          eq(assegnazioniCaselle.utenteId, utenteId),
          eq(assegnazioniCaselle.casellaId, casellaId),
        ),
      );
  }
}
