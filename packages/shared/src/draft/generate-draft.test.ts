import { describe, it, expect, vi, beforeEach } from "vitest";
import type { DraftEmailInput } from "./types.js";

const mockComplete = vi.fn();

vi.mock("../llm/client.js", () => ({
  complete: mockComplete,
}));

const { generateDraftEmail } = await import("./generate-draft.js");

const llmConfig = {
  primary: {
    provider: "groq",
    apiKey: "key",
    model: "llama-3.3-70b-versatile",
    baseURL: "https://api.groq.com/openai/v1",
  },
};

function llmResult(content: string) {
  return {
    content,
    usage: { promptTokens: 1, completionTokens: 1 },
    provider: "groq",
    model: "llama-3.3-70b-versatile",
  };
}

function input(overrides: Partial<DraftEmailInput> = {}): DraftEmailInput {
  return {
    clienteNome: "Mario Rossi",
    urgente: false,
    righe: [
      {
        descrizioneLibera: "Filtro aria",
        quantita: 2,
        codiceRisolto: "FA-002",
        prezzo: {
          prodottoId: 1,
          quantita: 2,
          prezzoListinoUnitario: 11,
          scontoClienteRichiesto: 5,
          scontoApplicato: 5,
          prezzoUnitarioNetto: 10.45,
          imponibile: 20.9,
          iva: 4.6,
          totale: 25.5,
        },
      },
    ],
    ...overrides,
  };
}

describe("generateDraftEmail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("compone oggetto/corpo dalla risposta LLM più la tabella prezzi renderizzata da codice", async () => {
    mockComplete.mockResolvedValueOnce(
      llmResult(
        JSON.stringify({
          oggetto: "Preventivo filtro aria",
          introduzione: "Gentile Mario Rossi, in risposta alla Sua richiesta:",
          chiusura: "Restiamo a disposizione per ulteriori informazioni.",
        }),
      ),
    );

    const draft = await generateDraftEmail(llmConfig, input());

    expect(draft.oggetto).toBe("Preventivo filtro aria");
    expect(draft.corpo).toContain("Gentile Mario Rossi");
    expect(draft.corpo).toContain("Filtro aria (FA-002)");
    expect(draft.corpo).toContain("€10.45");
    expect(draft.corpo).toContain("Restiamo a disposizione");

    // prosa = solo intro + chiusura (corpo editabile), senza tabella/prezzi (regola d'oro 1).
    expect(draft.prosa).toContain("Gentile Mario Rossi");
    expect(draft.prosa).toContain("Restiamo a disposizione");
    expect(draft.prosa).not.toContain("€10.45");
    expect(draft.prosa).not.toContain("Filtro aria (FA-002)");
  });

  it("non invia mai cifre di prezzo nel prompt all'LLM (regola d'oro 1)", async () => {
    mockComplete.mockResolvedValueOnce(
      llmResult(JSON.stringify({ oggetto: "x", introduzione: "y", chiusura: "z" })),
    );

    await generateDraftEmail(llmConfig, input());

    const [, messages] = mockComplete.mock.calls[0];
    const sentText = JSON.stringify(messages);
    expect(sentText).not.toContain("10.45");
    expect(sentText).not.toContain("20.9");
    expect(sentText).not.toContain("25.5");
  });

  it("lancia un errore se la risposta LLM non è JSON valido", async () => {
    mockComplete.mockResolvedValueOnce(llmResult("non sono JSON"));

    await expect(generateDraftEmail(llmConfig, input())).rejects.toThrow();
  });

  it("lancia un errore se manca un campo richiesto nella risposta LLM", async () => {
    mockComplete.mockResolvedValueOnce(llmResult(JSON.stringify({ oggetto: "solo oggetto" })));

    await expect(generateDraftEmail(llmConfig, input())).rejects.toThrow();
  });
});
