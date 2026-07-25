import { and, eq } from "drizzle-orm";
import { auth } from "../../../../auth";
import { getDb } from "../../../../lib/db";
import { allegatiEmail, emailRicevute } from "@ai-quotations/shared/db";
import { getObject } from "@ai-quotations/shared/storage";
import { casellaScopeFilter, visibleCasellaIds, type SessionUser } from "../../../../lib/rbac";

type Ctx = { params: Promise<{ id: string }> };

// Download di un allegato email dal content store (S3/MinIO). Proxy autenticato e filtrato per
// RBAC (regola d'oro 3): l'operatore scarica solo allegati di caselle a lui assegnate. NON usa
// presigned URL, che scavalcherebbero l'RBAC — i byte passano dalla route scoped.
export async function GET(_req: Request, ctx: Ctx) {
  const session = await auth();
  if (!session?.user) return Response.json({ error: "Non autenticato" }, { status: 401 });
  const user: SessionUser = { id: session.user.id, ruolo: session.user.ruolo };

  const { id } = await ctx.params;
  const db = getDb();
  const visible = await visibleCasellaIds(db, user);

  // casellaScopeFilter fail-closed: casella non visibile => nessuna riga => 404 (non distingue
  // "non esiste" da "non tuo", per non rivelare l'esistenza di allegati di altre caselle).
  const [row] = await db
    .select({
      path: allegatiEmail.path,
      filename: allegatiEmail.filename,
      contentType: allegatiEmail.contentType,
    })
    .from(allegatiEmail)
    .innerJoin(emailRicevute, eq(allegatiEmail.emailId, emailRicevute.id))
    .where(and(eq(allegatiEmail.id, Number(id)), casellaScopeFilter(visible, emailRicevute.casellaId)))
    .limit(1);

  if (!row) return Response.json({ error: "Non trovato" }, { status: 404 });

  const buffer = await getObject(row.path);
  const filename = row.filename ?? `allegato-${id}`;
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": row.contentType,
      "Content-Disposition": `attachment; filename="${encodeURIComponent(filename)}"`,
    },
  });
}
