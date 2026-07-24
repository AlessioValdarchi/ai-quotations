import { adminRoute } from "../../../../lib/admin-route";
import { getDb } from "../../../../lib/db";
import { listAssegnazioni, setAssegnazione } from "@ai-quotations/shared/caselle";

// GET: coppie (utenteId, casellaId) per la matrice. POST: toggle di una cella, effetto
// immediato sulla visibilità (l'helper RBAC rilegge assegnazioni_caselle a ogni richiesta).
export const GET = adminRoute(async () => {
  return Response.json(await listAssegnazioni(getDb()));
});

export const POST = adminRoute(async (req) => {
  const { utenteId, casellaId, assigned } = await req.json();
  await setAssegnazione(getDb(), Number(utenteId), Number(casellaId), Boolean(assigned));
  return Response.json({ ok: true });
});
