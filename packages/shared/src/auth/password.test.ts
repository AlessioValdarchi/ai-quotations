import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword } from "./password.js";

describe("password hashing (scrypt, stdlib)", () => {
  it("verifies a correct password against its hash", async () => {
    const stored = await hashPassword("s3cret-demo");
    expect(await verifyPassword("s3cret-demo", stored)).toBe(true);
  });

  it("rejects a wrong password", async () => {
    const stored = await hashPassword("s3cret-demo");
    expect(await verifyPassword("wrong", stored)).toBe(false);
  });

  it("uses a random salt: same password hashes differently, both verify", async () => {
    const a = await hashPassword("same");
    const b = await hashPassword("same");
    expect(a).not.toBe(b);
    expect(await verifyPassword("same", a)).toBe(true);
    expect(await verifyPassword("same", b)).toBe(true);
  });

  it("returns false on a malformed stored value instead of throwing", async () => {
    expect(await verifyPassword("x", "not-a-valid-hash")).toBe(false);
    expect(await verifyPassword("x", "")).toBe(false);
  });
});
