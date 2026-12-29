import { describe, it, expect, vi, beforeEach } from "vitest";

const mockComplete = vi.fn();

vi.mock("../llm/client.js", () => ({
  complete: mockComplete,
}));

const { extractEmailData } = await import("./extract.js");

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

describe("extractEmailData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the validated extraction for a well-formed JSON response", async () => {
    mockComplete.mockResolvedValueOnce(
      llmResult(
        '{"prodotti": [{"marca": "Same", "modello": "Dorado3 90 CVT", "descrizioneLibera": "trattore Same Dorado3 90 CVT", "quantita": 1}], "clienteNome": "Mario Bianchi", "urgente": false}',
      ),
    );

    const result = await extractEmailData(llmConfig, {
      subject: "Richiesta preventivo trattore Same",
      body: "Sono interessato al trattore Same Dorado3 90 CVT. Grazie, Mario Bianchi",
    });

    expect(result.prodotti).toEqual([
      {
        marca: "Same",
        modello: "Dorado3 90 CVT",
        descrizioneLibera: "trattore Same Dorado3 90 CVT",
        quantita: 1,
      },
    ]);
    expect(result.clienteNome).toBe("Mario Bianchi");
    expect(result.urgente).toBe(false);
  });

  it("defaults quantita to 1 when omitted on a product line", async () => {
    mockComplete.mockResolvedValueOnce(
      llmResult(
        '{"prodotti": [{"descrizioneLibera": "catena motosega"}], "urgente": false}',
      ),
    );

    const result = await extractEmailData(llmConfig, { subject: "x", body: "y" });

    expect(result.prodotti[0].quantita).toBe(1);
  });

  it("sends the subject and body inside the user message to the LLM", async () => {
    mockComplete.mockResolvedValueOnce(llmResult('{"prodotti": [], "urgente": false}'));

    await extractEmailData(llmConfig, { subject: "Oggetto test", body: "Corpo test" });

    const [, messages] = mockComplete.mock.calls[0];
    const userMessage = messages.find((m: { role: string }) => m.role === "user");
    expect(userMessage.content).toContain("Oggetto test");
    expect(userMessage.content).toContain("Corpo test");
  });

  it("throws when the LLM response is not valid JSON", async () => {
    mockComplete.mockResolvedValueOnce(llmResult("non sono JSON"));

    await expect(extractEmailData(llmConfig, { subject: "x", body: "y" })).rejects.toThrow();
  });

  it("defaults an omitted urgente and rejects a value of the wrong type", async () => {
    mockComplete.mockResolvedValueOnce(llmResult('{"prodotti": []}'));
    await expect(extractEmailData(llmConfig, { subject: "x", body: "y" })).resolves.toMatchObject({
      urgente: false,
    });

    mockComplete.mockResolvedValueOnce(llmResult('{"prodotti": [], "urgente": "true"}'));
    await expect(extractEmailData(llmConfig, { subject: "x", body: "y" })).rejects.toThrow();
  });
});
