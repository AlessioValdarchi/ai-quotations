import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);
const KEYLEN = 64;
const SALT_BYTES = 16;

// Hashing password con scrypt di node:crypto (stdlib, memory-hard) — nessuna dipendenza
// nativa (bcrypt/argon2) da compilare, coerente coi vincoli build pnpm/Windows del progetto.
// Formato stored: "scrypt$<saltHex>$<hashHex>". Unica implementazione condivisa tra seed
// (packages/shared) e authorize di Auth.js (apps/web), così hash e verifica non divergono mai.
export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const derived = (await scryptAsync(plain, salt, KEYLEN)) as Buffer;
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}

export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const salt = Buffer.from(parts[1], "hex");
  const expected = Buffer.from(parts[2], "hex");
  if (salt.length !== SALT_BYTES || expected.length !== KEYLEN) return false;
  const derived = (await scryptAsync(plain, salt, KEYLEN)) as Buffer;
  return timingSafeEqual(derived, expected);
}
