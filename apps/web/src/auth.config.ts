import type { NextAuthConfig } from "next-auth";
import type { Ruolo } from "./lib/roles";

// Config Auth.js edge-safe: nessun accesso DB qui. Il provider Credentials reale (che legge
// dal DB) vive in auth.ts (runtime node). Questo file è condiviso dal middleware (edge) e da
// auth.ts, così JWT/sessione/redirect sono definiti una volta sola.
export const authConfig: NextAuthConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt" },
  providers: [],
  callbacks: {
    // Enforcement centrale della sessione (middleware): /login e /api/auth/* pubblici, tutto
    // il resto richiede login → altrimenti redirect a pages.signIn.
    authorized({ auth, request }) {
      const isLoggedIn = !!auth?.user;
      const { pathname } = request.nextUrl;
      if (pathname.startsWith("/login") || pathname.startsWith("/api/auth")) {
        return true;
      }
      return isLoggedIn;
    },
    jwt({ token, user }) {
      if (user) {
        token.id = Number(user.id);
        token.ruolo = (user as { ruolo: Ruolo }).ruolo;
      }
      return token;
    },
    // Il param `session` del callback è un tipo-unione di @auth/core il cui `user.id` è un
    // target di scrittura `never`: ritorno un nuovo oggetto invece di assegnare in place.
    session({ session, token }) {
      return {
        ...session,
        user: {
          ...session.user,
          id: token.id as number,
          ruolo: token.ruolo as Ruolo,
        },
      };
    },
  },
};

export default authConfig;
