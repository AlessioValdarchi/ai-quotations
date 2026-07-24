import { adminRoute } from "../../../../../lib/admin-route";
import { getDb } from "../../../../../lib/db";
import { updateCasella, deleteCasella } from "@ai-quotations/shared/caselle";

type Ctx = { params: Promise<{ id: string }> };

// PATCH: aggiorna casella. Campo credenziale vuoto/assente => l'esistente NON viene toccato
// (gestito nel service, regola d'oro 4).
export const PATCH = adminRoute(async (req, ctx: Ctx) => {
  const { id } = await ctx.params;
  await updateCasella(getDb(), Number(id), await req.json());
  return Response.json({ ok: true });
});

export const DELETE = adminRoute(async (_req, ctx: Ctx) => {
  const { id } = await ctx.params;
  await deleteCasella(getDb(), Number(id));
  return Response.json({ ok: true });
});
