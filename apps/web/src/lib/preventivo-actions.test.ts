import { describe, it, expect, vi, beforeEach } from "vitest";

// RBAC mockato: utente admin che vede tutto (visibleCasellaIds=null, assertCasellaVisibile no-op).
vi.mock("./rbac", () => ({ visibleCasellaIds: vi.fn().mockResolvedValue(null) }));
vi.mock("./dashboard-data", () => ({ assertCasellaVisibile: vi.fn() }));

const { validateSconto, ScontoError, updateCorpoRisposta } = await import("./preventivo-actions");

describe("validateSconto (floor + motivazione, regola d'oro 1)", () => {
  it("accetta sconto 0 senza motivazione", () => {
    expect(() => validateSconto(0, undefined)).not.toThrow();
  });
  it("richiede motivazione se sconto > 0", () => {
    expect(() => validateSconto(5, undefined)).toThrow(ScontoError);
    expect(() => validateSconto(5, "   ")).toThrow(ScontoError);
    expect(() => validateSconto(5, "cliente storico")).not.toThrow();
  });
  it("rifiuta sconto oltre il tetto (10%)", () => {
    expect(() => validateSconto(11, "x")).toThrow(ScontoError);
  });
  it("rifiuta sconto negativo", () => {
    expect(() => validateSconto(-1, "x")).toThrow(ScontoError);
  });
});

// db finto: le select restituiscono, in ordine, i risultati in `rows` (prima assertPreventivoVisibile,
// poi la select dello stato). Cattura le set() dell'update e le values() dell'audit.
function makeDb(rows: unknown[][]) {
  let call = 0;
  const chain = {
    from: () => chain,
    innerJoin: () => chain,
    where: () => chain,
    orderBy: () => chain,
    limit: async () => rows[call++] ?? [],
  };
  const setWhere = vi.fn().mockResolvedValue(undefined);
  const set = vi.fn(() => ({ where: setWhere }));
  const values = vi.fn().mockResolvedValue(undefined);
  return {
    db: {
      select: () => chain,
      update: vi.fn(() => ({ set })),
      insert: vi.fn(() => ({ values })),
    } as never,
    set,
    values,
  };
}

const user = { id: 1, ruolo: "admin" as const };

describe("updateCorpoRisposta (prosa editabile, regola d'oro 1)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("persiste il testo su un preventivo in bozza e registra l'audit", async () => {
    const { db, set, values } = makeDb([[{ casellaId: 1, emailId: 2 }], [{ stato: "bozza" }]]);
    await updateCorpoRisposta(db, user, 5, "Gentile Rossi, a presto.");
    expect(set).toHaveBeenCalledWith({ corpoRisposta: "Gentile Rossi, a presto." });
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ azione: "modifica_corpo_risposta" }));
  });

  it("rifiuta la modifica se il preventivo è già inviato (stato terminale)", async () => {
    const { db, set } = makeDb([[{ casellaId: 1, emailId: 2 }], [{ stato: "inviato" }]]);
    await expect(updateCorpoRisposta(db, user, 5, "x")).rejects.toThrow(/inviato/);
    expect(set).not.toHaveBeenCalled();
  });

  it("rifiuta la modifica su preventivo eliminato", async () => {
    const { db, set } = makeDb([[{ casellaId: 1, emailId: 2 }], [{ stato: "eliminato" }]]);
    await expect(updateCorpoRisposta(db, user, 5, "x")).rejects.toThrow(/eliminato/);
    expect(set).not.toHaveBeenCalled();
  });
});
