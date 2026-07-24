import { adminRoute } from "../../../../lib/admin-route";
import { getDb } from "../../../../lib/db";
import { listCaselleForAdmin, createCasella } from "@ai-quotations/shared/caselle";

// GET: elenco caselle SENZA credenziali (mai ritornate dopo il salvataggio, regola d'oro 4).
export const GET = adminRoute(async () => {
  return Response.json(await listCaselleForAdmin(getDb()));
});

// POST: crea casella, credenziali cifrate prima di toccare il DB (nel service condiviso).
export const POST = adminRoute(async (req) => {
  const id = await createCasella(getDb(), await req.json());
  return Response.json({ id }, { status: 201 });
});
