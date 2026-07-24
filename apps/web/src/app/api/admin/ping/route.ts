import { adminRoute } from "../../../../lib/admin-route";

// Route admin di riferimento: guard tramite adminRoute (verifica ruolo server-side).
export const GET = adminRoute(async () => Response.json({ ok: true }));
