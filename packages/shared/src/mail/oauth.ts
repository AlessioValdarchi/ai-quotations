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
