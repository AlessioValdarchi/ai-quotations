import { decryptCredential } from "@ai-quotations/shared/crypto";

// Decifratura reale AES-256-GCM (T5.2, chiude il placeholder di T1.4). `credenziali_cifrate`
// contiene la password IMAP cifrata dall'admin nel pannello caselle; qui la si riporta in
// chiaro solo in memoria per costruire la connessione. Chiave da CREDENTIALS_ENCRYPTION_KEY.
export function decryptCredentials(encrypted: string): string {
  return decryptCredential(encrypted);
}
