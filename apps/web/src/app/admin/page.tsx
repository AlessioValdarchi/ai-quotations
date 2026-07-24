import { redirect } from "next/navigation";
import { auth } from "../../auth";
import { getDb } from "../../lib/db";
import {
  listCaselleForAdmin,
  listUtenti,
  listAssegnazioni,
} from "@ai-quotations/shared/caselle";
import { AdminClient } from "./AdminClient";

// Rotta admin protetta SERVER-SIDE (ui-spec §3.5): non basta nascondere la UI, il ruolo si
// verifica qui. Il middleware garantisce già la sessione; qui si esclude chi non è admin.
export default async function AdminPage() {
  const session = await auth();
  if (session?.user?.ruolo !== "admin") {
    redirect("/");
  }

  const db = getDb();
  const [caselle, utenti, assegnazioni] = await Promise.all([
    listCaselleForAdmin(db),
    listUtenti(db),
    listAssegnazioni(db),
  ]);

  return (
    <AdminClient caselle={caselle} utenti={utenti} assegnazioni={assegnazioni} />
  );
}
