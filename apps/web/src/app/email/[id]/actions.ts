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
  updateCorpoRisposta,
} from "../../../lib/preventivo-actions";
import { removeDraftFor, regenerateDraftFor } from "../../../lib/preventivo-draft";
import { visibleCasellaIds, type SessionUser } from "../../../lib/rbac";
import { composeQuoteEmail } from "../../../lib/compose-quote-email";
import { inviaPreventivo } from "../../../lib/send/send-quote";
import { createSendDb } from "../../../lib/send/create-send-db";
import { buildMailSenderForPreventivo } from "../../../lib/send/build-mail-sender";

async function currentUser(): Promise<SessionUser> {
  const s = await auth();
  return { id: s!.user.id, ruolo: s!.user.ruolo };
}

// Invio del preventivo (T5.6). Unica azione irreversibile: passa dall'orchestratore idempotente.
// Non lancia mai al client — ritorna un messaggio da mostrare nella UI.
export async function inviaAction(preventivoId: number, emailId: number): Promise<string> {
  try {
    const db = getDb();
    const user = await currentUser();
    if (user.ruolo !== "admin" && user.ruolo !== "operatore") return "Non autorizzato all'invio";

    const res = await inviaPreventivo(user, preventivoId, {
      sendDb: createSendDb(db),
      visibleCasellaIds: await visibleCasellaIds(db, user),
      compose: () => composeQuoteEmail(db, preventivoId),
      makeSender: () => buildMailSenderForPreventivo(db, preventivoId),
      sendEnabled: process.env.SEND_ENABLED === "true",
      redirectTo: process.env.SEND_REDIRECT_TO || undefined,
      rateLimitPerMin: Number(process.env.SEND_RATE_LIMIT_PER_MIN ?? 10),
    });

    revalidatePath(`/email/${emailId}`);
    revalidatePath("/");

    if (res.status === "inviato") return "Preventivo inviato ✓";
    if (res.status === "gia_inviato") return "Preventivo già inviato";
    return "Invio disabilitato (SEND_ENABLED=false)";
  } catch (e) {
    return `Errore invio: ${e instanceof Error ? e.message : String(e)}`;
  }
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

// Salva la prosa editabile del corpo email. Solo prosa (i prezzi restano dal DB, regola d'oro 1).
// Non lancia al client: ritorna un messaggio da mostrare nella UI.
export async function updateCorpoRispostaAction(formData: FormData): Promise<string> {
  const preventivoId = Number(formData.get("preventivoId"));
  const emailId = Number(formData.get("emailId"));
  const testo = (formData.get("corpo") as string | null) ?? "";
  try {
    await updateCorpoRisposta(getDb(), await currentUser(), preventivoId, testo);
    revalidatePath(`/email/${emailId}`);
    return "Testo risposta salvato ✓";
  } catch (e) {
    return `Errore: ${e instanceof Error ? e.message : String(e)}`;
  }
}
