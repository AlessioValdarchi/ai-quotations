import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Db } from "../db/client.js";
import { setAssegnazione } from "./assignments.js";

describe("setAssegnazione (matrice utenti<->caselle, effetto immediato)", () => {
  let insert: ReturnType<typeof vi.fn>;
  let values: ReturnType<typeof vi.fn>;
  let onConflictDoNothing: ReturnType<typeof vi.fn>;
  let del: ReturnType<typeof vi.fn>;
  let where: ReturnType<typeof vi.fn>;
  let db: Db;

  beforeEach(() => {
    onConflictDoNothing = vi.fn().mockResolvedValue(undefined);
    values = vi.fn(() => ({ onConflictDoNothing }));
    insert = vi.fn(() => ({ values }));
    where = vi.fn().mockResolvedValue(undefined);
    del = vi.fn(() => ({ where }));
    db = { insert, delete: del } as unknown as Db;
  });

  it("inserts the assignment (idempotent) when assigned=true", async () => {
    await setAssegnazione(db, 2, 5, true);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(values).toHaveBeenCalledWith({ utenteId: 2, casellaId: 5 });
    expect(onConflictDoNothing).toHaveBeenCalledTimes(1);
    expect(del).not.toHaveBeenCalled();
  });

  it("deletes the assignment when assigned=false", async () => {
    await setAssegnazione(db, 2, 5, false);
    expect(del).toHaveBeenCalledTimes(1);
    expect(where).toHaveBeenCalledTimes(1);
    expect(insert).not.toHaveBeenCalled();
  });
});
