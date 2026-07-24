import { and, eq } from "drizzle-orm";
import type { Db } from "@ai-quotations/shared/db";
import {
  preventiviGenerati,
  emailRicevute,
  righePreventivo,
  prodotti,
  auditLog,
} from "@ai-quotations/shared/db";
import {
  calculatePriceForProduct,
  TETTO_SCONTO_MASSIMO_PERCENTUALE,
} from "@ai-quotations/shared/pricing";
import { visibleCasellaIds, type SessionUser } from "./rbac";
import { assertCasellaVisibile } from "./dashboard-data";

export class ScontoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScontoError";
  }
}

// Sconto manuale ammesso solo entro il floor T3.3 e con motivazione (ui-spec §3.3, audit).
export function validateSconto(scontoPercentuale: number, motivazione: string | undefined): void {
  if (scontoPercentuale < 0 || scontoPercentuale > TETTO_SCONTO_MASSIMO_PERCENTUALE) {
    throw new ScontoError(`Sconto fuori range 0–${TETTO_SCONTO_MASSIMO_PERCENTUALE}%`);
  }
  if (scontoPercentuale > 0 && !motivazione?.trim()) {
    throw new ScontoError("Motivazione dello sconto obbligatoria");
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function audit(
  db: Db,
  user: SessionUser,
  preventivoId: number,
  azione: string,
  dettaglio?: string,
): Promise<void> {
  await db.insert(auditLog).values({
    preventivoId,
    utenteId: user.id,
    azione,
    dettaglio: dettaglio ?? null,
  });
}

// Guard RBAC: risale preventivo → email → casella e verifica visibilità (fail closed).
export async function assertPreventivoVisibile(
  db: Db,
  user: SessionUser,
  preventivoId: number,
): Promise<{ casellaId: number; emailId: number }> {
  const [row] = await db
    .select({ casellaId: emailRicevute.casellaId, emailId: emailRicevute.id })
    .from(preventiviGenerati)
    .innerJoin(emailRicevute, eq(preventiviGenerati.emailId, emailRicevute.id))
    .where(eq(preventiviGenerati.id, preventivoId))
    .limit(1);
  if (!row) throw new Error("Preventivo inesistente");
  const visible = await visibleCasellaIds(db, user);
  assertCasellaVisibile(visible, row.casellaId);
  return row;
}

// Approva: bozza → approvato. Blocco se una riga è "da verificare" (regola d'oro 2: inviabile
// solo con ogni riga prezzata; l'approvazione è il gate prima dell'invio T5.6).
export async function approvaPreventivo(
  db: Db,
  user: SessionUser,
  preventivoId: number,
): Promise<void> {
  await assertPreventivoVisibile(db, user, preventivoId);
  const righe = await db
    .select({ daVerificare: righePreventivo.daVerificare })
    .from(righePreventivo)
    .where(eq(righePreventivo.preventivoId, preventivoId));
  if (righe.some((r) => r.daVerificare)) {
    throw new Error("Preventivo con righe da verificare: non approvabile");
  }
  await db
    .update(preventiviGenerati)
    .set({ stato: "approvato" })
    .where(eq(preventiviGenerati.id, preventivoId));
  await audit(db, user, preventivoId, "approvato");
}

// Elimina: soft delete → Cestino. La riga esce dalle code ma resta ripristinabile.
// ponytail: rimozione della bozza dai Drafts della casella rimandata (serve provider IMAP +
// decrypt), tracciata come debito — qui solo stato DB + audit.
export async function eliminaPreventivo(
  db: Db,
  user: SessionUser,
  preventivoId: number,
): Promise<void> {
  await assertPreventivoVisibile(db, user, preventivoId);
  await db
    .update(preventiviGenerati)
    .set({ stato: "eliminato" })
    .where(eq(preventiviGenerati.id, preventivoId));
  await audit(db, user, preventivoId, "eliminato");
}

async function recomputeTotale(db: Db, preventivoId: number): Promise<void> {
  const righe = await db
    .select({ imponibile: righePreventivo.imponibile })
    .from(righePreventivo)
    .where(eq(righePreventivo.preventivoId, preventivoId));
  const totale = righe.reduce((s, r) => s + (r.imponibile ? Number(r.imponibile) : 0), 0);
  await db
    .update(preventiviGenerati)
    .set({ totale: totale.toFixed(2) })
    .where(eq(preventiviGenerati.id, preventivoId));
}

// Modifica riga: cambia quantità (e sconto manuale opzionale). Il prezzo si RICALCOLA dal
// listino nel DB (regola d'oro 1), mai digitato. Macchine mai scontate. Ricalcola il totale.
export async function updateRiga(
  db: Db,
  user: SessionUser,
  rigaId: number,
  input: { quantita: number; scontoPercentuale?: number; motivazione?: string },
): Promise<void> {
  const [riga] = await db
    .select()
    .from(righePreventivo)
    .where(eq(righePreventivo.id, rigaId))
    .limit(1);
  if (!riga) throw new Error("Riga inesistente");
  await assertPreventivoVisibile(db, user, riga.preventivoId);
  if (!riga.prodottoId) throw new Error("Riga da verificare: prodotto non assegnato");
  if (!Number.isFinite(input.quantita) || input.quantita <= 0) {
    throw new Error("Quantità non valida");
  }

  const [prod] = await db
    .select({ tipo: prodotti.tipo, prezzoListino: prodotti.prezzoListino })
    .from(prodotti)
    .where(eq(prodotti.id, riga.prodottoId))
    .limit(1);
  if (!prod) throw new Error("Prodotto non trovato");

  const sconto = input.scontoPercentuale ?? Number(riga.scontoPercentuale);
  validateSconto(sconto, input.motivazione);
  if (prod.tipo === "macchina" && sconto > 0) {
    throw new ScontoError("Le macchine non sono scontabili");
  }

  // Verifica di esistenza/attività prodotto tramite il motore (regola d'oro 1): il listino
  // resta quello del DB, lo sconto manuale è applicato deterministicamente entro il floor.
  const price = await calculatePriceForProduct(db, {
    prodottoId: riga.prodottoId,
    quantita: input.quantita,
  });
  if (!price) throw new Error("Prodotto non prezzabile (assente o non attivo)");

  const listino = Number(prod.prezzoListino);
  const nettoUnitario = round2(listino * (1 - sconto / 100));
  const imponibile = round2(nettoUnitario * input.quantita);

  await db
    .update(righePreventivo)
    .set({
      quantita: String(input.quantita),
      scontoPercentuale: sconto.toFixed(2),
      prezzoUnitario: nettoUnitario.toFixed(2),
      imponibile: imponibile.toFixed(2),
    })
    .where(eq(righePreventivo.id, rigaId));

  await recomputeTotale(db, riga.preventivoId);
  await audit(
    db,
    user,
    riga.preventivoId,
    "modificato",
    `riga ${rigaId}: qty=${input.quantita}, sconto=${sconto}%${input.motivazione ? ` (${input.motivazione})` : ""}`,
  );
}
