// Helper una-tantum: ottiene un refresh token Gmail da incollare nel pannello admin.
// Uso: GMAIL_CLIENT_ID=... GMAIL_CLIENT_SECRET=... pnpm --filter @ai-quotations/shared gmail:authorize
import { createInterface } from "node:readline/promises";
import { OAuth2Client } from "google-auth-library";

const SCOPES = [
  "https://www.googleapis.com/auth/gmail.modify",
  "https://www.googleapis.com/auth/gmail.compose",
  "https://www.googleapis.com/auth/gmail.send",
];

const clientId = process.env.GMAIL_CLIENT_ID;
const clientSecret = process.env.GMAIL_CLIENT_SECRET;
if (!clientId || !clientSecret) {
  console.error("Imposta GMAIL_CLIENT_ID e GMAIL_CLIENT_SECRET nell'ambiente.");
  process.exit(1);
}

const oauth = new OAuth2Client({ clientId, clientSecret, redirectUri: "urn:ietf:wg:oauth:2.0:oob" });
const url = oauth.generateAuthUrl({ access_type: "offline", prompt: "consent", scope: SCOPES });
console.log("\n1) Apri questo URL, autorizza, copia il codice:\n\n" + url + "\n");

const rl = createInterface({ input: process.stdin, output: process.stdout });
const code = (await rl.question("2) Incolla qui il codice: ")).trim();
rl.close();

const { tokens } = await oauth.getToken(code);
if (!tokens.refresh_token) {
  console.error("Nessun refresh_token restituito. Ripeti con prompt=consent e access_type=offline.");
  process.exit(1);
}
console.log("\nrefresh_token (incollalo nel form casella):\n\n" + tokens.refresh_token + "\n");
