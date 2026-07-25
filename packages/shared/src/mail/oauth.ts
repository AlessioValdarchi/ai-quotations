import { z } from "zod";
import { OAuth2Client } from "google-auth-library";
import { gmail, type gmail_v1 } from "@googleapis/gmail";

// Credenziali OAuth di una casella Gmail: JSON cifrato in caselle_email.credenziali_cifrate.
export const GmailCredentialsSchema = z.object({
  clientId: z.string().min(1),
  clientSecret: z.string().min(1),
  refreshToken: z.string().min(1),
});
export type GmailCredentials = z.infer<typeof GmailCredentialsSchema>;

// Parsa+valida il JSON decifrato (regola d'oro 7: mai fidarsi del blob).
export function parseGmailCredentials(decryptedJson: string): GmailCredentials {
  return GmailCredentialsSchema.parse(JSON.parse(decryptedJson));
}

// Client Gmail autenticato: OAuth2Client con refresh token, l'access token è ottenuto e
// rinnovato automaticamente dalla libreria a ogni chiamata API.
export function gmailClientFor(creds: GmailCredentials): gmail_v1.Gmail {
  const auth = new OAuth2Client({ clientId: creds.clientId, clientSecret: creds.clientSecret });
  auth.setCredentials({ refresh_token: creds.refreshToken });
  return gmail({ version: "v1", auth });
}

// --- Microsoft Graph (T1.3) ------------------------------------------------

// Credenziali OAuth di una casella Outlook/M365: JSON cifrato in credenziali_cifrate.
// tenantId = "consumers" per @outlook/@hotmail personali, oppure il tenant id M365.
export const GraphCredentialsSchema = z.object({
  clientId: z.string().min(1),
  clientSecret: z.string().min(1),
  refreshToken: z.string().min(1),
  tenantId: z.string().min(1),
});
export type GraphCredentials = z.infer<typeof GraphCredentialsSchema>;

export function parseGraphCredentials(decryptedJson: string): GraphCredentials {
  return GraphCredentialsSchema.parse(JSON.parse(decryptedJson));
}

// Cache access token per scadenza, chiave = refresh token (identifica la mailbox). Diversamente da
// Gmail (dove OAuth2Client rinnova da solo) qui gestiamo il refresh-token grant a mano via fetch,
// senza @azure/msal-node: Graph non ha un client Node leggero equivalente a OAuth2Client.
const graphTokenCache = new Map<string, { token: string; expiresAt: number }>();

export async function getGraphAccessToken(creds: GraphCredentials): Promise<string> {
  const hit = graphTokenCache.get(creds.refreshToken);
  if (hit && Date.now() < hit.expiresAt) return hit.token;

  const res = await fetch(`https://login.microsoftonline.com/${creds.tenantId}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      grant_type: "refresh_token",
      refresh_token: creds.refreshToken,
      scope: "https://graph.microsoft.com/.default",
    }),
  });
  if (!res.ok) {
    throw new Error(`Errore refresh token Microsoft (${res.status}): ${await res.text().catch(() => "")}`);
  }
  const data = (await res.json()) as { access_token: string; expires_in?: number };
  // Buffer di 60s: rinnova prima della scadenza reale per non usare un token già scaduto in volo.
  const expiresAt = Date.now() + (data.expires_in ?? 3600) * 1000 - 60_000;
  graphTokenCache.set(creds.refreshToken, { token: data.access_token, expiresAt });
  return data.access_token;
}
