import { describe, it, expect, vi, beforeEach } from "vitest";
import { inviaPreventivo, type SendDb, type InviaDeps } from "./send-quote";
import type { MailSender } from "./types";
import { ForbiddenCasella } from "../dashboard-data";

const user = { id: 9, name: "Op", ruolo: "operatore" as const };

function makeSendDb(over: Partial<SendDb> = {}): SendDb {
  return {
    load: vi.fn().mockResolvedValue({
      preventivoId: 1, stato: "approvato", casellaId: 5, from: "venditore@test.it", righeDaVerificare: false,
    }),
    countRecentSends: vi.fn().mockResolvedValue(0),
    claim: vi.fn().mockResolvedValue(true),
    finalize: vi.fn().mockResolvedValue(undefined),
    revert: vi.fn().mockResolvedValue(undefined),
    audit: vi.fn().mockResolvedValue(undefined),
    ...over,
  };
}

const sender: MailSender & { send: ReturnType<typeof vi.fn> } = { send: vi.fn() };

function makeCompose() {
  return vi.fn().mockResolvedValue({
    to: "cliente@example.it", subject: "Preventivo 2026-004", text: "corpo",
    pdfBuffer: Buffer.from("PDF"), pdfFilename: "2026-004.pdf",
    pdfLines: [], numeroPreventivo: "2026-004", casellaId: 5,
  });
}

function makeDeps(over: Partial<InviaDeps> = {}): InviaDeps {
  return {
    sendDb: makeSendDb(),
    visibleCasellaIds: null, // admin: tutte
    compose: makeCompose(),
    makeSender: () => Promise.resolve(sender),
    sendEnabled: true,
    redirectTo: undefined,
    rateLimitPerMin: 10,
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  sender.send.mockResolvedValue({ messageId: "<msg-123@test.it>" });
});

describe("inviaPreventivo", () => {
  it("invia un preventivo approvato: claim → send → finalize + audit", async () => {
    const deps = makeDeps();
    const res = await inviaPreventivo(user, 1, deps);

    expect(res).toEqual({ status: "inviato", messageId: "<msg-123@test.it>" });
    expect(deps.sendDb.claim).toHaveBeenCalledWith(1);
    expect(sender.send).toHaveBeenCalledTimes(1);
    expect((sender.send as any).mock.calls[0][0]).toMatchObject({ to: "cliente@example.it", from: "venditore@test.it" });
    expect(deps.sendDb.finalize).toHaveBeenCalledWith(1, "<msg-123@test.it>");
    expect(deps.sendDb.audit).toHaveBeenCalledWith(1, 9, "inviato", expect.stringContaining("<msg-123@test.it>"));
  });

  it("preventivo già 'inviato' → gia_inviato, nessun claim, nessun invio (idempotente)", async () => {
    const deps = makeDeps({ sendDb: makeSendDb({ load: vi.fn().mockResolvedValue({ preventivoId: 1, stato: "inviato", casellaId: 5, from: "v@test.it", righeDaVerificare: false }) }) });
    const res = await inviaPreventivo(user, 1, deps);
    expect(res).toEqual({ status: "gia_inviato" });
    expect(deps.sendDb.claim).not.toHaveBeenCalled();
    expect(sender.send).not.toHaveBeenCalled();
  });

  it("claim che non aggancia (race/altro invio) → gia_inviato, nessun invio", async () => {
    const deps = makeDeps({ sendDb: makeSendDb({ claim: vi.fn().mockResolvedValue(false) }) });
    const res = await inviaPreventivo(user, 1, deps);
    expect(res).toEqual({ status: "gia_inviato" });
    expect(sender.send).not.toHaveBeenCalled();
  });

  it("preventivo non approvato (bozza) → errore, nessun invio", async () => {
    const deps = makeDeps({ sendDb: makeSendDb({ load: vi.fn().mockResolvedValue({ preventivoId: 1, stato: "bozza", casellaId: 5, from: "v@test.it", righeDaVerificare: false }) }) });
    await expect(inviaPreventivo(user, 1, deps)).rejects.toThrow(/approvat/i);
    expect(sender.send).not.toHaveBeenCalled();
  });

  it("riga da verificare → errore (regola d'oro 2), nessun invio", async () => {
    const deps = makeDeps({ sendDb: makeSendDb({ load: vi.fn().mockResolvedValue({ preventivoId: 1, stato: "approvato", casellaId: 5, from: "v@test.it", righeDaVerificare: true }) }) });
    await expect(inviaPreventivo(user, 1, deps)).rejects.toThrow(/verificare/i);
    expect(deps.sendDb.claim).not.toHaveBeenCalled();
    expect(sender.send).not.toHaveBeenCalled();
  });

  it("casella non visibile all'utente → ForbiddenCasella, nessun invio (RBAC)", async () => {
    const deps = makeDeps({ visibleCasellaIds: [99] }); // casella 5 non tra le assegnate
    await expect(inviaPreventivo(user, 1, deps)).rejects.toThrow(ForbiddenCasella);
    expect(sender.send).not.toHaveBeenCalled();
  });

  it("rate limit superato → errore, nessun invio", async () => {
    const deps = makeDeps({ sendDb: makeSendDb({ countRecentSends: vi.fn().mockResolvedValue(10) }), rateLimitPerMin: 10 });
    await expect(inviaPreventivo(user, 1, deps)).rejects.toThrow(/troppi|limit/i);
    expect(sender.send).not.toHaveBeenCalled();
  });

  it("SEND_ENABLED=false → disabilitato, stato invariato, nessun invio", async () => {
    const deps = makeDeps({ sendEnabled: false });
    const res = await inviaPreventivo(user, 1, deps);
    expect(res).toEqual({ status: "disabilitato" });
    expect(deps.sendDb.claim).not.toHaveBeenCalled();
    expect(sender.send).not.toHaveBeenCalled();
  });

  it("SEND_REDIRECT_TO dirotta il destinatario all'indirizzo di test", async () => {
    const deps = makeDeps({ redirectTo: "test-inbox@dev.local" });
    await inviaPreventivo(user, 1, deps);
    expect((sender.send as any).mock.calls[0][0].to).toBe("test-inbox@dev.local");
  });

  it("casella senza parametri SMTP → errore PRIMA del claim (stato intatto)", async () => {
    const deps = makeDeps({ makeSender: () => Promise.reject(new Error("SMTP non configurato")) });
    await expect(inviaPreventivo(user, 1, deps)).rejects.toThrow(/SMTP/);
    expect(deps.sendDb.claim).not.toHaveBeenCalled();
    expect(deps.sendDb.revert).not.toHaveBeenCalled();
    expect(sender.send).not.toHaveBeenCalled();
  });

  it("invio fallito → revert ad approvato + audit invio_fallito, rilancia", async () => {
    sender.send.mockRejectedValue(new Error("SMTP 550 rifiutato"));
    const deps = makeDeps();
    await expect(inviaPreventivo(user, 1, deps)).rejects.toThrow(/550/);
    expect(deps.sendDb.revert).toHaveBeenCalledWith(1);
    expect(deps.sendDb.audit).toHaveBeenCalledWith(1, 9, "invio_fallito", expect.stringContaining("550"));
    expect(deps.sendDb.finalize).not.toHaveBeenCalled();
  });
});
