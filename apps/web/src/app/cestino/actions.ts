"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../../auth";
import { getDb } from "../../lib/db";
import { ripristinaPreventivo } from "../../lib/preventivo-actions";

export async function ripristinaAction(preventivoId: number) {
  const s = await auth();
  await ripristinaPreventivo(getDb(), { id: s!.user.id, ruolo: s!.user.ruolo }, preventivoId);
  revalidatePath("/cestino");
  revalidatePath("/");
}
