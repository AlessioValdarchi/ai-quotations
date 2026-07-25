import { describe, it, expect, vi, beforeEach } from "vitest";

const { authMock } = vi.hoisted(() => ({ authMock: vi.fn() }));
vi.mock("../auth", () => ({ auth: authMock }));

import { adminRoute } from "./admin-route";

describe("adminRoute (guard admin + validazione)", () => {
  beforeEach(() => authMock.mockReset());

  it("403 when the session is not admin, without running the handler", async () => {
    authMock.mockResolvedValue({ user: { id: 2, ruolo: "operatore" } });
    const handler = vi.fn(async () => Response.json({ ok: true }));
    const res = await adminRoute(handler)(new Request("http://x"));
    expect(res.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });

  it("403 when anonymous", async () => {
    authMock.mockResolvedValue(null);
    const res = await adminRoute(async () => Response.json({ ok: true }))(new Request("http://x"));
    expect(res.status).toBe(403);
  });

  it("runs the handler for an admin session and returns its response", async () => {
    authMock.mockResolvedValue({ user: { id: 1, ruolo: "admin" } });
    const res = await adminRoute(async () => Response.json({ ok: true }))(new Request("http://x"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("translates a ZodError from the handler into 400", async () => {
    authMock.mockResolvedValue({ user: { id: 1, ruolo: "admin" } });
    const handler = async () => {
      throw Object.assign(new Error("bad input"), { name: "ZodError", issues: [] });
    };
    const res = await adminRoute(handler)(new Request("http://x"));
    expect(res.status).toBe(400);
  });

  it("translates a CasellaConfigError from the handler into 400 with its Italian message", async () => {
    authMock.mockResolvedValue({ user: { id: 1, ruolo: "admin" } });
    const handler = async () => {
      throw Object.assign(new Error("Cambiando provider è obbligatorio reinserire le credenziali della casella"), {
        name: "CasellaConfigError",
      });
    };
    const res = await adminRoute(handler)(new Request("http://x"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Cambiando provider è obbligatorio reinserire le credenziali della casella" });
  });

  it("passes request and context args through to the handler", async () => {
    authMock.mockResolvedValue({ user: { id: 1, ruolo: "admin" } });
    const handler = vi.fn(async () => Response.json({ ok: true }));
    const req = new Request("http://x");
    const ctx = { params: Promise.resolve({ id: "7" }) };
    await adminRoute(handler)(req, ctx);
    expect(handler).toHaveBeenCalledWith(req, ctx);
  });
});
