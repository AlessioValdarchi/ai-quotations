import { adminRoute } from "../../../../../lib/admin-route";
import { testCasellaConnection } from "@ai-quotations/shared/caselle";

// POST: "Testa connessione" PRIMA del salvataggio — riceve i parametri (credenziali in chiaro
// dal form) e verifica lettura IMAP + invio SMTP. Le credenziali non vengono salvate né loggate.
export const POST = adminRoute(async (req) => {
  const b = await req.json();
  const result = await testCasellaConnection({
    provider: b.provider,
    host: b.host ?? null,
    port: b.port ?? null,
    secure: b.secure ?? true,
    cartella: b.cartella ?? "INBOX",
    user: b.indirizzo,
    pass: b.credenzialeLettura ?? "",
    smtpHost: b.smtpHost ?? null,
    smtpPort: b.smtpPort ?? null,
    smtpSecure: b.smtpSecure ?? true,
    smtpUser: b.smtpUser ?? null,
    smtpPass: b.credenzialeInvio ?? null,
  });
  return Response.json(result);
});
