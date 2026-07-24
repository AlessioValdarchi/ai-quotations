import { adminRoute } from "../../../../lib/admin-route";
import { getDb } from "../../../../lib/db";
import { listUtenti } from "@ai-quotations/shared/caselle";

export const GET = adminRoute(async () => {
  return Response.json(await listUtenti(getDb()));
});
