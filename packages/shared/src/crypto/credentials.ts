import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";

// Cifratura at-rest delle credenziali caselle (regola d'oro 4): AES-256-GCM con node:crypto.
// Chiave da env CREDENTIALS_ENCRYPTION_KEY (32 byte, base64). Formato stored:
//   v1:<ivHex>:<authTagHex>:<cipherHex>
// GCM autentica: un ciphertext manomesso o una chiave errata fanno fallire final() → throw
// (fail loud, mai una password sbagliata restituita in silenzio).
const IV_BYTES = 12;

function loadKey(): Buffer {
  const raw = process.env.CREDENTIALS_ENCRYPTION_KEY;
  if (!raw) {
    throw new Error("CREDENTIALS_ENCRYPTION_KEY non impostata");
  }
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) {
    throw new Error(
      "CREDENTIALS_ENCRYPTION_KEY deve essere 32 byte in base64 (genera con: openssl rand -base64 32)",
    );
  }
  return key;
}

export function encryptCredential(plaintext: string, key: Buffer = loadKey()): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${enc.toString("hex")}`;
}

export function decryptCredential(stored: string, key: Buffer = loadKey()): string {
  const parts = stored.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Credenziale cifrata in formato non valido");
  }
  const iv = Buffer.from(parts[1], "hex");
  const tag = Buffer.from(parts[2], "hex");
  const data = Buffer.from(parts[3], "hex");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const dec = Buffer.concat([decipher.update(data), decipher.final()]);
  return dec.toString("utf8");
}
