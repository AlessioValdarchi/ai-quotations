import { adminRoute } from "../../../../../lib/admin-route";
import { getDb } from "../../../../../lib/db";
import { updateRuoloUtente, deleteUtente } from "@ai-quotations/shared/caselle";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = adminRoute(async (req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { ruolo } = await req.json();
  await updateRuoloUtente(getDb(), Number(id), ruolo);
  return Response.json({ ok: true });
});

export const DELETE = adminRoute(async (_req, ctx: Ctx) => {
  const { id } = await ctx.params;
  await deleteUtente(getDb(), Number(id));
  return Response.json({ ok: true });
});
