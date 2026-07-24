"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "../../../auth";
import { getDb } from "../../../lib/db";
import {
  approvaPreventivo,
  eliminaPreventivo,
  updateRiga,
} from "../../../lib/preventivo-actions";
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
  await eliminaPreventivo(getDb(), await currentUser(), preventivoId);
  redirect("/");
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
