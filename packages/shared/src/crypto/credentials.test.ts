import { describe, it, expect } from "vitest";
import { randomBytes } from "node:crypto";
import { encryptCredential, decryptCredential } from "./credentials.js";

const key = randomBytes(32);

describe("credential encryption (AES-256-GCM)", () => {
  it("round-trips a value", () => {
    const enc = encryptCredential("imap-password-123", key);
    expect(decryptCredential(enc, key)).toBe("imap-password-123");
  });

  it("produces a v1-tagged ciphertext that does not contain the plaintext", () => {
    const enc = encryptCredential("super-secret", key);
    expect(enc.startsWith("v1:")).toBe(true);
    expect(enc).not.toContain("super-secret");
  });

  it("uses a random IV: same plaintext encrypts to different ciphertext", () => {
    expect(encryptCredential("x", key)).not.toBe(encryptCredential("x", key));
  });

  it("throws when the ciphertext was tampered with (GCM auth tag)", () => {
    const enc = encryptCredential("secret", key);
    const parts = enc.split(":");
    parts[3] = parts[3].slice(0, -1) + (parts[3].endsWith("0") ? "1" : "0");
    expect(() => decryptCredential(parts.join(":"), key)).toThrow();
  });

  it("throws when decrypted with the wrong key", () => {
    const enc = encryptCredential("secret", key);
    expect(() => decryptCredential(enc, randomBytes(32))).toThrow();
  });

  it("throws on a malformed stored value", () => {
    expect(() => decryptCredential("not-valid", key)).toThrow();
    expect(() => decryptCredential("v1:aa:bb", key)).toThrow();
    expect(() => decryptCredential("v2:aa:bb:cc", key)).toThrow();
  });

  it("round-trips a UTF-8 JSON payload (SMTP {user,pass})", () => {
    const payload = JSON.stringify({ user: "màrio@x.it", pass: "pià-123-çèé" });
    expect(decryptCredential(encryptCredential(payload, key), key)).toBe(payload);
  });
});
