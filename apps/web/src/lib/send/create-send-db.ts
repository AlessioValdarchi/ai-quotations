import { and, eq, gte, sql } from "drizzle-orm";
import type { Db } from "@ai-quotations/shared/db";
import {
  preventiviGenerati,
  emailRicevute,
  caselleEmail,
  righePreventivo,
  auditLog,
} from "@ai-quotations/shared/db";
import type { SendDb } from "./send-quote";

// Implementazione drizzle del confine DB dell'invio (verificata dal vivo). La logica di decisione
// vive in send-quote.ts (testata con un fake SendDb).
export function createSendDb(db: Db): SendDb {
  return {
    async load(preventivoId) {
      const [row] = await db
        .select({
          preventivoId: preventiviGenerati.id,
          stato: preventiviGenerati.stato,
          casellaId: emailRicevute.casellaId,
          from: caselleEmail.indirizzo,
        })
        .from(preventiviGenerati)
        .innerJoin(emailRicevute, eq(preventiviGenerati.emailId, emailRicevute.id))
        .innerJoin(caselleEmail, eq(emailRicevute.casellaId, caselleEmail.id))
        .where(eq(preventiviGenerati.id, preventivoId))
        .limit(1);
      if (!row) return undefined;

      const righe = await db
        .select({ dv: righePreventivo.daVerificare })
        .from(righePreventivo)
        .where(eq(righePreventivo.preventivoId, preventivoId));

      return { ...row, righeDaVerificare: righe.some((r) => r.dv) };
    },

    async countRecentSends(userId, since) {
      const [r] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.utenteId, userId),
            eq(auditLog.azione, "inviato"),
            gte(auditLog.createdAt, since),
          ),
        );
      return r?.n ?? 0;
    },

    async claim(preventivoId) {
      // UPDATE condizionale: aggancia solo se ancora 'approvato'. Idempotente contro doppio invio.
      const rows = await db
        .update(preventiviGenerati)
        .set({ stato: "inviato", inviatoAt: new Date() })
        .where(and(eq(preventiviGenerati.id, preventivoId), eq(preventiviGenerati.stato, "approvato")))
        .returning({ id: preventiviGenerati.id });
      return rows.length > 0;
    },

    async finalize(preventivoId, messageId) {
      await db
        .update(preventiviGenerati)
        .set({ inviatoMessageId: messageId })
        .where(eq(preventiviGenerati.id, preventivoId));
    },

    async revert(preventivoId) {
      await db
        .update(preventiviGenerati)
        .set({ stato: "approvato", inviatoAt: null })
        .where(eq(preventiviGenerati.id, preventivoId));
    },

    async audit(preventivoId, userId, azione, dettaglio) {
      await db.insert(auditLog).values({ preventivoId, utenteId: userId, azione, dettaglio: dettaglio ?? null });
    },
  };
}
