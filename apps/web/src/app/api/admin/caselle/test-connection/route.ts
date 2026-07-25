import { adminRoute } from "../../../../../lib/admin-route";
import { testCasellaConnection } from "@ai-quotations/shared/caselle";

// POST: "Testa connessione" PRIMA del salvataggio — riceve i parametri (credenziali in chiaro
// dal form) e verifica lettura + invio. Le credenziali non vengono salvate né loggate.
export const POST = adminRoute(async (req) => {
  const b = await req.json();
  // gmail: il form invia i 3 campi oauth* invece di credenzialeLettura; il test-connection
  // condiviso si aspetta il JSON {clientId,clientSecret,refreshToken} nel campo `pass`
  // (stessa forma con cui il service li cifra, vedi buildGmailCredentialJson).
  const pass =
    b.provider === "gmail"
      ? JSON.stringify({
          clientId: b.oauthClientId,
          clientSecret: b.oauthClientSecret,
          refreshToken: b.oauthRefreshToken,
        })
      : (b.credenzialeLettura ?? "");
  const result = await testCasellaConnection({
    provider: b.provider,
    host: b.host ?? null,
    port: b.port ?? null,
    secure: b.secure ?? true,
    cartella: b.cartella ?? "INBOX",
    user: b.indirizzo,
    pass,
    smtpHost: b.smtpHost ?? null,
    smtpPort: b.smtpPort ?? null,
    smtpSecure: b.smtpSecure ?? true,
    smtpUser: b.smtpUser ?? null,
    smtpPass: b.credenzialeInvio ?? null,
  });
  return Response.json(result);
});
