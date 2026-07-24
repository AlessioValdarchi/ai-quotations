import { auth } from "../../../../auth";
import { requireAdmin, ForbiddenError } from "../../../../lib/rbac";

// Route admin di riferimento (T5.1): stabilisce il pattern di guard che T5.2 riuserà su ogni
// API di configurazione. Verifica il ruolo SERVER-SIDE (requireAdmin), non nascondendo la UI.
export async function GET() {
  const session = await auth();
  try {
    requireAdmin(session?.user);
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return Response.json({ error: "Accesso negato" }, { status: 403 });
    }
    throw error;
  }
  return Response.json({ ok: true });
}
