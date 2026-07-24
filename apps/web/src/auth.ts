import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { authenticateUser } from "./lib/authenticate";
import { getDb } from "./lib/db";

// Config completa (runtime node): aggiunge il provider Credentials con accesso al DB. Il
// modulo di INVIO email non è qui e non è importabile dal worker (regola d'oro 2) — questo
// file gestisce solo l'autenticazione.
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      authorize: async (credentials) => {
        const email = credentials?.email;
        const password = credentials?.password;
        if (typeof email !== "string" || typeof password !== "string") {
          return null;
        }
        const user = await authenticateUser(getDb(), email, password);
        if (!user) return null;
        return {
          id: String(user.id),
          name: user.nome,
          email: user.email,
          ruolo: user.ruolo,
        };
      },
    }),
  ],
});
