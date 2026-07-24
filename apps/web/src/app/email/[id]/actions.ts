"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "../../../auth";
import { getDb } from "../../../lib/db";
import {
  approvaPreventivo,
  eliminaPreventivo,
  updateRiga,
  sostituisciProdotto,
  aggiungiRiga,
  rimuoviRiga,
  assertPreventivoVisibile,
} from "../../../lib/preventivo-actions";
import { removeDraftFor, regenerateDraftFor } from "../../../lib/preventivo-draft";
import type { SessionUser } from "../../../lib/rbac";

async function currentUser(): Promise<SessionUser> {
  const s = await auth();
  return { id: s!.user.id, ruolo: s!.user.ruolo };
}

export async function approvaAction(preventivoId: number, emailId: number) {
  await approvaPreventivo(getDb(), await currentUser(), preventivoId);
  revalidatePath(`/email/${emailId}`);
  revalidatePath("/");
}

export async function eliminaAction(preventivoId: number) {
  const db = getDb();
  await eliminaPreventivo(db, await currentUser(), preventivoId);
  // Rimuove anche la bozza dai Drafts della casella (ui-spec §3.4). Best-effort.
  await removeDraftFor(db, preventivoId);
  redirect("/");
}

export async function rigeneraBozzaAction(preventivoId: number, emailId: number) {
  // Rigenera PDF dalle righe correnti e sostituisce la bozza (ui-spec §3.3). Guard esplicito.
  const db = getDb();
  await assertPreventivoVisibile(db, await currentUser(), preventivoId);
  await regenerateDraftFor(db, preventivoId);
  revalidatePath(`/email/${emailId}`);
}

export async function modificaRigaAction(formData: FormData) {
  const rigaId = Number(formData.get("rigaId"));
  const emailId = Number(formData.get("emailId"));
  const quantita = Number(formData.get("quantita"));
  const scontoRaw = formData.get("sconto");
  const sconto = scontoRaw ? Number(scontoRaw) : undefined;
  const motivazione = (formData.get("motivazione") as string | null)?.trim() || undefined;
  await updateRiga(getDb(), await currentUser(), rigaId, {
    quantita,
    scontoPercentuale: sconto,
    motivazione,
  });
  revalidatePath(`/email/${emailId}`);
}

export async function sostituisciProdottoAction(formData: FormData) {
  const rigaId = Number(formData.get("rigaId"));
  const emailId = Number(formData.get("emailId"));
  const prodottoId = Number(formData.get("prodottoId"));
  await sostituisciProdotto(getDb(), await currentUser(), rigaId, prodottoId);
  revalidatePath(`/email/${emailId}`);
}

export async function aggiungiRigaAction(formData: FormData) {
  const preventivoId = Number(formData.get("preventivoId"));
  const emailId = Number(formData.get("emailId"));
  const prodottoId = Number(formData.get("prodottoId"));
  const quantita = Number(formData.get("quantita"));
  await aggiungiRiga(getDb(), await currentUser(), preventivoId, prodottoId, quantita);
  revalidatePath(`/email/${emailId}`);
}

export async function rimuoviRigaAction(rigaId: number, emailId: number) {
  await rimuoviRiga(getDb(), await currentUser(), rigaId);
  revalidatePath(`/email/${emailId}`);
}
