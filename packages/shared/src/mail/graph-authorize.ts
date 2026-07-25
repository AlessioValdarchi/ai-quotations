// Helper una-tantum: ottiene un refresh token Microsoft Graph da incollare nel pannello admin.
// Uso: GRAPH_CLIENT_ID=... GRAPH_CLIENT_SECRET=... [GRAPH_TENANT_ID=consumers] \
//   pnpm --filter @ai-quotations/shared graph:authorize
// L'app Azure va registrata multi-tenant + account personali, con il redirect URI qui sotto
// aggiunto tra "Mobile and desktop applications".
import { createInterface } from "node:readline/promises";

const SCOPE = "offline_access Mail.ReadWrite Mail.Send";
const REDIRECT_URI = "https://login.microsoftonline.com/common/oauth2/nativeclient";

const clientId = process.env.GRAPH_CLIENT_ID;
const clientSecret = process.env.GRAPH_CLIENT_SECRET;
const tenantId = process.env.GRAPH_TENANT_ID || "consumers";
if (!clientId || !clientSecret) {
  console.error("Imposta GRAPH_CLIENT_ID e GRAPH_CLIENT_SECRET nell'ambiente (GRAPH_TENANT_ID opzionale, default 'consumers').");
  process.exit(1);
}

const authUrl =
  `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/authorize?` +
  new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: REDIRECT_URI,
    response_mode: "query",
    scope: SCOPE,
  }).toString();

console.log("\n1) Apri questo URL, autorizza, poi copia il valore del parametro `code` dall'URL di redirect:\n\n" + authUrl + "\n");

const rl = createInterface({ input: process.stdin, output: process.stdout });
const code = (await rl.question("2) Incolla qui il code: ")).trim();
rl.close();

const res = await fetch(`https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`, {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: "authorization_code",
    code,
    redirect_uri: REDIRECT_URI,
    scope: SCOPE,
  }),
});
if (!res.ok) {
  console.error(`Errore token (${res.status}): ${await res.text().catch(() => "")}`);
  process.exit(1);
}
const tokens = (await res.json()) as { refresh_token?: string };
if (!tokens.refresh_token) {
  console.error("Nessun refresh_token restituito. Verifica che lo scope includa offline_access.");
  process.exit(1);
}
console.log("\nrefresh_token (incollalo nel form casella, con tenantId = " + tenantId + "):\n\n" + tokens.refresh_token + "\n");
