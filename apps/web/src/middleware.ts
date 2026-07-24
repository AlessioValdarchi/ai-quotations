import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

// Enforcement centrale della sessione su ogni richiesta (tranne asset statici). Usa la
// config edge-safe (nessun DB): decodifica il JWT dal cookie e applica il callback
// `authorized`. Il controllo di ruolo admin resta server-side sulle singole API (requireAdmin).
export const { auth: middleware } = NextAuth(authConfig);

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
