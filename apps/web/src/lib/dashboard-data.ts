import { and, desc, eq, ne } from "drizzle-orm";
import type { Db } from "@ai-quotations/shared/db";
import {
  emailRicevute,
  preventiviGenerati,
  caselleEmail,
  righePreventivo,
  allegatiEmail,
} from "@ai-quotations/shared/db";
import {
  visibleCasellaIds,
  casellaScopeFilter,
  type SessionUser,
} from "./rbac";

export type StatoEmail = "nuovo" | "elaborato" | "escalation";
export type StatoPreventivo = "bozza" | "approvato" | "eliminato" | "inviato";
export type Colonna = "ricevute" | "pronti" | "approvati" | "inviati" | "da_verificare";

// Errore di visibilità: l'operatore ha chiesto una casella non assegnata (fail closed → 403).
export class ForbiddenCasella extends Error {
  constructor() {
    super("Casella non visibile");
    this.name = "ForbiddenCasella";
  }
}

// Colonna della dashboard. escalation domina (è il segnale "serve l'operatore"), poi lo stato
// preventivo. Nessun preventivo ancora → "ricevute".
export function deriveColonna(
  statoEmail: StatoEmail,
  statoPreventivo: StatoPreventivo | null,
): Colonna {
  if (statoEmail === "escalation") return "da_verificare";
  if (statoPreventivo === "inviato") return "inviati";
  if (statoPreventivo === "approvato") return "approvati";
  if (statoPreventivo === "bozza") return "pronti";
  return "ricevute";
}

// Guard per il dettaglio: visibleIds null = admin (tutto); altrimenti la casella deve essere
// tra le assegnate, lista vuota compresa (fail closed).
export function assertCasellaVisibile(
  visibleIds: number[] | null,
  casellaId: number,
): void {
  if (visibleIds === null) return;
  if (!visibleIds.includes(casellaId)) throw new ForbiddenCasella();
}

export type QueueItem = {
  emailId: number;
  casellaId: number;
  casellaNome: string;
  mittente: string;
  oggetto: string | null;
  dataRicezione: Date;
  preventivoId: number | null;
  statoPreventivo: StatoPreventivo | null;
  totale: string | null;
  colonna: Colonna;
};

export async function listVisibleCaselle(
  db: Db,
  user: SessionUser,
): Promise<{ id: number; nome: string }[]> {
  const visible = await visibleCasellaIds(db, user);
  const scope = casellaScopeFilter(visible, caselleEmail.id);
  return db
    .select({ id: caselleEmail.id, nome: caselleEmail.nome })
    .from(caselleEmail)
    .where(scope)
    .orderBy(caselleEmail.nome);
}

// Coda dashboard: tutte le email visibili (con eventuale preventivo non eliminato), filtrate
// SEMPRE da casellaScopeFilter (regola d'oro 3). Se casellaId è passato, deve essere visibile.
export async function listQueue(
  db: Db,
  user: SessionUser,
  casellaId?: number,
): Promise<QueueItem[]> {
  const visible = await visibleCasellaIds(db, user);
  if (casellaId != null) assertCasellaVisibile(visible, casellaId);

  const scope = casellaScopeFilter(visible, emailRicevute.casellaId);
  const conds = [
    scope,
    casellaId != null ? eq(emailRicevute.casellaId, casellaId) : undefined,
    // preventivi eliminati vanno nel Cestino, non in coda
    ne(preventiviGenerati.stato, "eliminato"),
  ];

  const rows = await db
    .select({
      emailId: emailRicevute.id,
      casellaId: emailRicevute.casellaId,
      casellaNome: caselleEmail.nome,
      mittente: emailRicevute.mittente,
      oggetto: emailRicevute.oggetto,
      dataRicezione: emailRicevute.dataRicezione,
      statoEmail: emailRicevute.stato,
      preventivoId: preventiviGenerati.id,
      statoPreventivo: preventiviGenerati.stato,
      totale: preventiviGenerati.totale,
    })
    .from(emailRicevute)
    .innerJoin(caselleEmail, eq(emailRicevute.casellaId, caselleEmail.id))
    .leftJoin(
      preventiviGenerati,
      and(
        eq(preventiviGenerati.emailId, emailRicevute.id),
        ne(preventiviGenerati.stato, "eliminato"),
      ),
    )
    .where(and(...conds.filter((c) => c !== undefined)))
    .orderBy(desc(emailRicevute.dataRicezione));

  return rows.map((r) => ({
    emailId: r.emailId,
    casellaId: r.casellaId,
    casellaNome: r.casellaNome,
    mittente: r.mittente,
    oggetto: r.oggetto,
    dataRicezione: r.dataRicezione,
    preventivoId: r.preventivoId,
    statoPreventivo: r.statoPreventivo,
    totale: r.totale,
    colonna: deriveColonna(r.statoEmail as StatoEmail, r.statoPreventivo as StatoPreventivo | null),
  }));
}

// Cestino (ui-spec §3.4): preventivi soft-deleted, ripristinabili. Filtrato RBAC come la coda.
export async function listCestino(
  db: Db,
  user: SessionUser,
): Promise<
  { preventivoId: number; casellaNome: string; mittente: string; oggetto: string | null; emailId: number; totale: string | null }[]
> {
  const visible = await visibleCasellaIds(db, user);
  const scope = casellaScopeFilter(visible, emailRicevute.casellaId);
  return db
    .select({
      preventivoId: preventiviGenerati.id,
      emailId: emailRicevute.id,
      casellaNome: caselleEmail.nome,
      mittente: emailRicevute.mittente,
      oggetto: emailRicevute.oggetto,
      totale: preventiviGenerati.totale,
    })
    .from(preventiviGenerati)
    .innerJoin(emailRicevute, eq(preventiviGenerati.emailId, emailRicevute.id))
    .innerJoin(caselleEmail, eq(emailRicevute.casellaId, caselleEmail.id))
    .where(and(scope, eq(preventiviGenerati.stato, "eliminato")))
    .orderBy(desc(preventiviGenerati.createdAt));
}

export type EmailDetail = Awaited<ReturnType<typeof getEmailDetail>>;

// Dettaglio email+preventivo con guard RBAC: se la casella non è visibile → ForbiddenCasella.
export async function getEmailDetail(db: Db, user: SessionUser, emailId: number) {
  const [email] = await db
    .select({
      id: emailRicevute.id,
      casellaId: emailRicevute.casellaId,
      casellaNome: caselleEmail.nome,
      mittente: emailRicevute.mittente,
      oggetto: emailRicevute.oggetto,
      corpo: emailRicevute.corpo,
      dataRicezione: emailRicevute.dataRicezione,
      classificazione: emailRicevute.classificazione,
      stato: emailRicevute.stato,
    })
    .from(emailRicevute)
    .innerJoin(caselleEmail, eq(emailRicevute.casellaId, caselleEmail.id))
    .where(eq(emailRicevute.id, emailId))
    .limit(1);

  if (!email) return null;
  const visible = await visibleCasellaIds(db, user);
  assertCasellaVisibile(visible, email.casellaId);

  const [preventivo] = await db
    .select()
    .from(preventiviGenerati)
    .where(
      and(eq(preventiviGenerati.emailId, emailId), ne(preventiviGenerati.stato, "eliminato")),
    )
    .limit(1);

  const righe = preventivo
    ? await db
        .select()
        .from(righePreventivo)
        .where(eq(righePreventivo.preventivoId, preventivo.id))
        .orderBy(righePreventivo.id)
    : [];

  const allegati = await db
    .select({ id: allegatiEmail.id, filename: allegatiEmail.filename })
    .from(allegatiEmail)
    .where(eq(allegatiEmail.emailId, emailId));

  return { email, preventivo: preventivo ?? null, righe, allegati };
}
