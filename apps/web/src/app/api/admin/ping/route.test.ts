import { describe, it, expect, vi, beforeEach } from "vitest";

// auth() mockato: la route non deve caricare NextAuth/pg. Controlliamo la sessione per test.
const { authMock } = vi.hoisted(() => ({ authMock: vi.fn() }));
vi.mock("../../../../auth", () => ({ auth: authMock }));

import { GET } from "./route";

describe("GET /api/admin/ping (guard admin server-side)", () => {
  beforeEach(() => authMock.mockReset());

  it("200 for an admin session", async () => {
    authMock.mockResolvedValue({ user: { id: 1, ruolo: "admin" } });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("403 for an operatore session (plan criterion: admin API from operatore → 403)", async () => {
    authMock.mockResolvedValue({ user: { id: 2, ruolo: "operatore" } });
    expect((await GET()).status).toBe(403);
  });

  it("403 for a viewer session", async () => {
    authMock.mockResolvedValue({ user: { id: 3, ruolo: "viewer" } });
    expect((await GET()).status).toBe(403);
  });

  it("403 for an anonymous request (no session)", async () => {
    authMock.mockResolvedValue(null);
    expect((await GET()).status).toBe(403);
  });
});
