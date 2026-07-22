import { describe, it, expect, vi, beforeEach } from "vitest";

const mockComplete = vi.fn();

vi.mock("../llm/client.js", () => ({
  complete: mockComplete,
}));

const { classifyEmail } = await import("./classify.js");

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

describe("classifyEmail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the validated classification for a well-formed JSON response", async () => {
    mockComplete.mockResolvedValueOnce(
      llmResult('{"class": "preventivo_macchina", "confidence": 0.95}'),
    );

    const result = await classifyEmail(llmConfig, {
      subject: "Preventivo trattore Same",
      body: "Vorrei un preventivo per il Same Dorado3 90 CVT",
    });

    expect(result).toEqual({ class: "preventivo_macchina", confidence: 0.95 });
  });

  it("sends the subject and body inside the user message to the LLM", async () => {
    mockComplete.mockResolvedValueOnce(llmResult('{"class": "spam", "confidence": 0.9}'));

    await classifyEmail(llmConfig, { subject: "Oggetto test", body: "Corpo test" });

    const [, messages] = mockComplete.mock.calls[0];
    const userMessage = messages.find((m: { role: string }) => m.role === "user");
    expect(userMessage.content).toContain("Oggetto test");
    expect(userMessage.content).toContain("Corpo test");
  });

  it("throws when the LLM response is not valid JSON", async () => {
    mockComplete.mockResolvedValueOnce(llmResult("non sono JSON"));

    await expect(
      classifyEmail(llmConfig, { subject: "x", body: "y" }),
    ).rejects.toThrow();
  });

  it("throws when class is outside the 6-value enum", async () => {
    mockComplete.mockResolvedValueOnce(
      llmResult('{"class": "non_esiste", "confidence": 0.5}'),
    );

    await expect(
      classifyEmail(llmConfig, { subject: "x", body: "y" }),
    ).rejects.toThrow();
  });
});
