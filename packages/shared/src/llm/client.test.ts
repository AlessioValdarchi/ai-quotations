import { describe, it, expect, vi, beforeEach } from "vitest";

const mockCreate = vi.fn();
const mockGetCached = vi.fn();
const mockSetCached = vi.fn();

vi.mock("openai", () => ({
  default: vi.fn().mockImplementation(() => ({
    chat: { completions: { create: mockCreate } },
  })),
}));

vi.mock("./cache.js", () => ({
  getCachedCompletion: mockGetCached,
  setCachedCompletion: mockSetCached,
}));

const { complete } = await import("./client.js");

const primary = {
  provider: "gemini",
  apiKey: "gemini-key",
  model: "gemini-2.0-flash",
  baseURL: "https://gemini.example/openai/v1",
};
const fallback = {
  provider: "groq",
  apiKey: "groq-key",
  model: "llama-3.3-70b-versatile",
  baseURL: "https://groq.example/openai/v1",
};
const messages = [{ role: "user" as const, content: "ciao" }];

function apiError(status: number) {
  const err = new Error(`http ${status}`) as Error & { status: number };
  err.status = status;
  return err;
}

describe("complete", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCached.mockResolvedValue(undefined);
  });

  it("returns mapped result on first success", async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: "risposta" } }],
      usage: { prompt_tokens: 10, completion_tokens: 4 },
    });

    const result = await complete({ primary }, messages);

    expect(result).toEqual({
      content: "risposta",
      usage: { promptTokens: 10, completionTokens: 4 },
      provider: "gemini",
      model: "gemini-2.0-flash",
    });
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it("retries transient errors (429) on primary before succeeding", async () => {
    mockCreate
      .mockRejectedValueOnce(apiError(429))
      .mockResolvedValueOnce({
        choices: [{ message: { content: "ok" } }],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      });

    const result = await complete({ primary }, messages);

    expect(result.content).toBe("ok");
    expect(mockCreate).toHaveBeenCalledTimes(2);
  }, 10000);

  it("falls back to secondary provider once primary retries are exhausted", async () => {
    mockCreate
      .mockRejectedValueOnce(apiError(500))
      .mockRejectedValueOnce(apiError(500))
      .mockRejectedValueOnce(apiError(500))
      .mockResolvedValueOnce({
        choices: [{ message: { content: "dal fallback" } }],
        usage: { prompt_tokens: 2, completion_tokens: 2 },
      });

    const result = await complete({ primary, fallback }, messages);

    expect(result.provider).toBe("groq");
    expect(result.content).toBe("dal fallback");
    expect(mockCreate).toHaveBeenCalledTimes(4);
  }, 10000);

  it("throws immediately on a non-transient error without retrying (no fallback configured)", async () => {
    mockCreate.mockRejectedValueOnce(apiError(401));

    await expect(complete({ primary }, messages)).rejects.toThrow();
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it("falls back on a non-transient primary error when a fallback is configured", async () => {
    mockCreate.mockRejectedValueOnce(apiError(401)).mockResolvedValueOnce({
      choices: [{ message: { content: "dal fallback" } }],
      usage: { prompt_tokens: 1, completion_tokens: 1 },
    });

    const result = await complete({ primary, fallback }, messages);

    expect(result.provider).toBe("groq");
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });

  it("returns the cached result without calling the provider on a cache hit", async () => {
    mockGetCached.mockResolvedValueOnce({
      content: "dalla cache",
      usage: { promptTokens: 1, completionTokens: 1 },
      provider: "gemini",
      model: "gemini-2.0-flash",
    });

    const result = await complete({ primary }, messages);

    expect(result.content).toBe("dalla cache");
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("stores the result in cache after a successful call", async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: "risposta" } }],
      usage: { prompt_tokens: 10, completion_tokens: 4 },
    });

    await complete({ primary }, messages);

    expect(mockSetCached).toHaveBeenCalledTimes(1);
  });
});
