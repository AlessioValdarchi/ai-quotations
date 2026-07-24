import type { Ruolo } from "../lib/roles";

// Augmentation: id numerico (per le query RBAC) + ruolo su sessione, User e JWT.
// Session.user è ridefinito per intero: NON interseco DefaultSession["user"] perché quello
// porta id:string e "number & string" collasserebbe a never.
declare module "next-auth" {
  interface Session {
    user: {
      id: number;
      ruolo: Ruolo;
      name?: string | null;
      email?: string | null;
      image?: string | null;
    };
  }
  interface User {
    ruolo: Ruolo;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: number;
    ruolo: Ruolo;
  }
}
