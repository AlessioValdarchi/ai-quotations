import { adminRoute } from "../../../../lib/admin-route";
import { getDb } from "../../../../lib/db";
import { listUtenti, createUtente } from "@ai-quotations/shared/caselle";

export const GET = adminRoute(async () => {
  return Response.json(await listUtenti(getDb()));
});

// POST: crea utente (password hashata nel service, mai in chiaro).
export const POST = adminRoute(async (req) => {
  const id = await createUtente(getDb(), await req.json());
  return Response.json({ id }, { status: 201 });
});
