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

// Ripristino dal Cestino: eliminato → bozza (ui-spec §3.4).
export async function ripristinaPreventivo(
  db: Db,
  user: SessionUser,
  preventivoId: number,
): Promise<void> {
  await assertPreventivoVisibile(db, user, preventivoId);
  await db
    .update(preventiviGenerati)
    .set({ stato: "bozza" })
    .where(eq(preventiviGenerati.id, preventivoId));
  await audit(db, user, preventivoId, "ripristinato");
}

// Aggiorna la prosa editabile del corpo email. Regola d'oro 1: si tocca SOLO la prosa (intro/note/
// chiusura), righe+totale restano generati dal DB in composizione. Bloccata su stato terminale
// (inviato) e su eliminato. La bozza mailbox si allinea al prossimo invio/rigenerazione, dove
// composeQuoteEmail rilegge corpo_risposta (stesso pattern di modifica righe: persiste, non regenera).
export async function updateCorpoRisposta(
  db: Db,
  user: SessionUser,
  preventivoId: number,
  testo: string,
): Promise<void> {
  await assertPreventivoVisibile(db, user, preventivoId);
  const [p] = await db
    .select({ stato: preventiviGenerati.stato })
    .from(preventiviGenerati)
    .where(eq(preventiviGenerati.id, preventivoId))
    .limit(1);
  if (!p) throw new Error("Preventivo inesistente");
  if (p.stato === "inviato" || p.stato === "eliminato") {
    throw new Error(`Testo non modificabile: preventivo ${p.stato}`);
  }
  await db
    .update(preventiviGenerati)
    .set({ corpoRisposta: testo })
    .where(eq(preventiviGenerati.id, preventivoId));
  await audit(db, user, preventivoId, "modifica_corpo_risposta");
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

// Prezzo di una riga dal listino nel DB (regola d'oro 1) con sconto manuale entro il floor.
async function computeRigaPricing(
  db: Db,
  prodottoId: number,
  quantita: number,
  sconto: number,
): Promise<{ descrizione: string; nettoUnitario: number; imponibile: number }> {
  const [prod] = await db
    .select({
      tipo: prodotti.tipo,
      codice: prodotti.codice,
      marca: prodotti.marca,
      modello: prodotti.modello,
      prezzoListino: prodotti.prezzoListino,
    })
    .from(prodotti)
    .where(eq(prodotti.id, prodottoId))
    .limit(1);
  if (!prod) throw new Error("Prodotto non trovato");
  if (prod.tipo === "macchina" && sconto > 0) {
    throw new ScontoError("Le macchine non sono scontabili");
  }
  const price = await calculatePriceForProduct(db, { prodottoId, quantita });
  if (!price) throw new Error("Prodotto non prezzabile (assente o non attivo)");
  const listino = Number(prod.prezzoListino);
  const nettoUnitario = round2(listino * (1 - sconto / 100));
  const descrizione = [prod.marca, prod.modello].filter(Boolean).join(" ") + ` (${prod.codice})`;
  return { descrizione, nettoUnitario, imponibile: round2(nettoUnitario * quantita) };
}

// Sostituisce il prodotto abbinato a una riga (ricerca catalogo lato UI): risolve una riga
// "da verificare" o ne cambia il prodotto. Prezzo ricalcolato, riga non più da verificare.
export async function sostituisciProdotto(
  db: Db,
  user: SessionUser,
  rigaId: number,
  prodottoId: number,
): Promise<void> {
  const [riga] = await db.select().from(righePreventivo).where(eq(righePreventivo.id, rigaId)).limit(1);
  if (!riga) throw new Error("Riga inesistente");
  await assertPreventivoVisibile(db, user, riga.preventivoId);
  const quantita = Number(riga.quantita);
  const p = await computeRigaPricing(db, prodottoId, quantita, 0);
  await db
    .update(righePreventivo)
    .set({
      prodottoId,
      descrizione: p.descrizione,
      scontoPercentuale: "0",
      prezzoUnitario: p.nettoUnitario.toFixed(2),
      imponibile: p.imponibile.toFixed(2),
      daVerificare: false,
      motivoVerifica: null,
    })
    .where(eq(righePreventivo.id, rigaId));
  await recomputeTotale(db, riga.preventivoId);
  await audit(db, user, riga.preventivoId, "modificato", `riga ${rigaId}: prodotto → ${prodottoId}`);
}

export async function aggiungiRiga(
  db: Db,
  user: SessionUser,
  preventivoId: number,
  prodottoId: number,
  quantita: number,
): Promise<void> {
  await assertPreventivoVisibile(db, user, preventivoId);
  if (!Number.isFinite(quantita) || quantita <= 0) throw new Error("Quantità non valida");
  const p = await computeRigaPricing(db, prodottoId, quantita, 0);
  await db.insert(righePreventivo).values({
    preventivoId,
    prodottoId,
    descrizione: p.descrizione,
    quantita: String(quantita),
    prezzoUnitario: p.nettoUnitario.toFixed(2),
    imponibile: p.imponibile.toFixed(2),
    daVerificare: false,
  });
  await recomputeTotale(db, preventivoId);
  await audit(db, user, preventivoId, "modificato", `aggiunta riga prodotto ${prodottoId} x${quantita}`);
}

export async function rimuoviRiga(db: Db, user: SessionUser, rigaId: number): Promise<void> {
  const [riga] = await db.select().from(righePreventivo).where(eq(righePreventivo.id, rigaId)).limit(1);
  if (!riga) throw new Error("Riga inesistente");
  await assertPreventivoVisibile(db, user, riga.preventivoId);
  await db.delete(righePreventivo).where(eq(righePreventivo.id, rigaId));
  await recomputeTotale(db, riga.preventivoId);
  await audit(db, user, riga.preventivoId, "modificato", `rimossa riga ${rigaId}`);
}
