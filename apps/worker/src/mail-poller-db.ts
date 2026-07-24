import { eq } from "drizzle-orm";
import {
  caselleEmail,
  emailRicevute,
  allegatiEmail,
  type Db,
} from "@ai-quotations/shared/db";
import type { EmailClass } from "@ai-quotations/shared/classifier";

export type CaselleRow = typeof caselleEmail.$inferSelect;

export type NewEmailRicevuta = {
  casellaId: number;
  messageId: string;
  mittente: string;
  oggetto?: string;
  corpo?: string;
  dataRicezione: Date;
  classificazione: EmailClass;
};

export type NewAllegato = {
  emailId: number;
  filename?: string;
  contentType: string;
  size: number;
  path: string;
};

export interface PollerDb {
  getActiveCaselle(): Promise<CaselleRow[]>;
  // Ritorna l'id se l'email è stata inserita ora, undefined se già presente (dedup).
  insertEmailIfNew(row: NewEmailRicevuta): Promise<{ id: number } | undefined>;
  insertAllegato(row: NewAllegato): Promise<void>;
  // Esito del poll per casella (T5.5): errore=null azzera lo stato "Errore", altrimenti lo scrive.
  recordPollResult(casellaId: number, errore: string | null): Promise<void>;
}

export function createPollerDb(db: Db): PollerDb {
  return {
    async getActiveCaselle() {
      return db.select().from(caselleEmail).where(eq(caselleEmail.attiva, true));
    },

    async insertEmailIfNew(row) {
      const [inserted] = await db
        .insert(emailRicevute)
        .values(row)
        .onConflictDoNothing()
        .returning({ id: emailRicevute.id });
      return inserted;
    },

    async insertAllegato(row) {
      await db.insert(allegatiEmail).values(row);
    },

    async recordPollResult(casellaId, errore) {
      await db
        .update(caselleEmail)
        .set({ ultimoErrore: errore, ultimoPollAt: new Date() })
        .where(eq(caselleEmail.id, casellaId));
    },
  };
}
