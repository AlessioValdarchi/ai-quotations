import { auth } from "../auth";
import { requireAdmin, ForbiddenError } from "./rbac";

// Wrapper per le API admin (T5.2): verifica il ruolo admin server-side (requireAdmin) su OGNI
// route di configurazione, traduce ForbiddenError in 403 e ZodError in 400. Le route restano
// thin: parse + chiamata al service condiviso. Il ruolo NON si controlla solo nascondendo la UI.
type RouteHandler<T extends unknown[]> = (
  req: Request,
  ...args: T
) => Promise<Response>;

export function adminRoute<T extends unknown[]>(handler: RouteHandler<T>): RouteHandler<T> {
  return async (req: Request, ...args: T): Promise<Response> => {
    const session = await auth();
    try {
      requireAdmin(session?.user);
    } catch (error) {
      if (error instanceof ForbiddenError) {
        return Response.json({ error: "Accesso negato" }, { status: 403 });
      }
      throw error;
    }
    try {
      return await handler(req, ...args);
    } catch (error) {
      // ZodError da un package diverso: confronto per nome (instanceof non attraversa i confini).
      if (error instanceof Error && error.name === "ZodError") {
        return Response.json({ error: "Dati non validi" }, { status: 400 });
      }
      throw error;
    }
  };
}
