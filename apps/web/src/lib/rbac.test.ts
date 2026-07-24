import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Db } from "@ai-quotations/shared/db";
import { emailRicevute } from "@ai-quotations/shared/db";
import {
  visibleCasellaIds,
  casellaScopeFilter,
  isAdmin,
  requireAdmin,
  ForbiddenError,
} from "./rbac";

function makeChain(rows: unknown[]) {
  const chain: Record<string, unknown> = {
    from: vi.fn(() => chain),
    where: vi.fn(() => chain),
    then: (resolve: (v: unknown[]) => void) => resolve(rows),
  };
  return chain;
}

describe("visibleCasellaIds", () => {
  let mockSelect: ReturnType<typeof vi.fn>;
  let db: Db;

  beforeEach(() => {
    mockSelect = vi.fn();
    db = { select: mockSelect } as unknown as Db;
  });

  it("returns null for admin (all caselle, no restriction) without querying", async () => {
    const ids = await visibleCasellaIds(db, { id: 1, ruolo: "admin" });
    expect(ids).toBeNull();
    expect(mockSelect).not.toHaveBeenCalled();
  });

  it("returns only assigned casella ids for an operatore", async () => {
    mockSelect.mockReturnValueOnce(makeChain([{ casellaId: 5 }, { casellaId: 8 }]));
    const ids = await visibleCasellaIds(db, { id: 2, ruolo: "operatore" });
    expect(ids).toEqual([5, 8]);
  });

  it("returns an empty list for an operatore with no assignments", async () => {
    mockSelect.mockReturnValueOnce(makeChain([]));
    const ids = await visibleCasellaIds(db, { id: 3, ruolo: "operatore" });
    expect(ids).toEqual([]);
  });

  it("scopes a viewer to assigned caselle too (not all)", async () => {
    mockSelect.mockReturnValueOnce(makeChain([{ casellaId: 9 }]));
    const ids = await visibleCasellaIds(db, { id: 4, ruolo: "viewer" });
    expect(ids).toEqual([9]);
  });
});

describe("casellaScopeFilter (injection point, regola d'oro 3)", () => {
  const col = emailRicevute.casellaId;

  it("returns undefined for admin (null scope) = no WHERE restriction", () => {
    expect(casellaScopeFilter(null, col)).toBeUndefined();
  });

  it("returns a defined filter for an empty list (fail closed, sees nothing)", () => {
    // Critical: empty must NOT collapse to 'no filter' (which would leak all caselle).
    expect(casellaScopeFilter([], col)).toBeDefined();
    expect(casellaScopeFilter([], col)).not.toBeUndefined();
  });

  it("returns a defined filter for a non-empty list", () => {
    expect(casellaScopeFilter([1, 2], col)).toBeDefined();
  });
});

describe("requireAdmin / isAdmin (admin API guard, server-side)", () => {
  it("isAdmin true only for admin", () => {
    expect(isAdmin({ id: 1, ruolo: "admin" })).toBe(true);
    expect(isAdmin({ id: 2, ruolo: "operatore" })).toBe(false);
    expect(isAdmin({ id: 3, ruolo: "viewer" })).toBe(false);
    expect(isAdmin(null)).toBe(false);
    expect(isAdmin(undefined)).toBe(false);
  });

  it("requireAdmin passes for admin", () => {
    expect(() => requireAdmin({ id: 1, ruolo: "admin" })).not.toThrow();
  });

  it("requireAdmin throws ForbiddenError for operatore, viewer, and anonymous", () => {
    expect(() => requireAdmin({ id: 2, ruolo: "operatore" })).toThrow(ForbiddenError);
    expect(() => requireAdmin({ id: 3, ruolo: "viewer" })).toThrow(ForbiddenError);
    expect(() => requireAdmin(null)).toThrow(ForbiddenError);
    expect(() => requireAdmin(undefined)).toThrow(ForbiddenError);
  });
});
