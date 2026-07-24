import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Db } from "@ai-quotations/shared/db";
import { hashPassword } from "@ai-quotations/shared/auth";
import { authenticateUser } from "./authenticate";

function makeChain(rows: unknown[]) {
  const chain: Record<string, unknown> = {
    from: vi.fn(() => chain),
    where: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    then: (resolve: (v: unknown[]) => void) => resolve(rows),
  };
  return chain;
}

describe("authenticateUser", () => {
  let mockSelect: ReturnType<typeof vi.fn>;
  let db: Db;

  beforeEach(() => {
    mockSelect = vi.fn();
    db = { select: mockSelect } as unknown as Db;
  });

  it("returns the user (without the hash) on correct credentials", async () => {
    const passwordHash = await hashPassword("demo1234");
    mockSelect.mockReturnValueOnce(
      makeChain([{ id: 2, nome: "Op", email: "op@x.it", ruolo: "operatore", passwordHash }]),
    );

    const user = await authenticateUser(db, "op@x.it", "demo1234");

    expect(user).toEqual({ id: 2, nome: "Op", email: "op@x.it", ruolo: "operatore" });
  });

  it("returns null on wrong password", async () => {
    const passwordHash = await hashPassword("demo1234");
    mockSelect.mockReturnValueOnce(
      makeChain([{ id: 2, nome: "Op", email: "op@x.it", ruolo: "operatore", passwordHash }]),
    );

    expect(await authenticateUser(db, "op@x.it", "wrong")).toBeNull();
  });

  it("returns null when the user does not exist", async () => {
    mockSelect.mockReturnValueOnce(makeChain([]));
    expect(await authenticateUser(db, "ghost@x.it", "x")).toBeNull();
  });

  it("returns null when the user has no password set (legacy row from T0.3)", async () => {
    mockSelect.mockReturnValueOnce(
      makeChain([{ id: 1, nome: "A", email: "a@x.it", ruolo: "admin", passwordHash: null }]),
    );
    expect(await authenticateUser(db, "a@x.it", "whatever")).toBeNull();
  });
});
