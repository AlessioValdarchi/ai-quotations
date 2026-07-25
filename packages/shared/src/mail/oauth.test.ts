import { describe, it, expect, vi } from "vitest";

const mockGmail = vi.fn(() => ({ __client: true }));
vi.mock("@googleapis/gmail", () => ({ gmail: mockGmail }));

const setCredentials = vi.fn();
class FakeOAuth2Client {
  constructor(public opts: unknown) {}
  setCredentials = setCredentials;
}
vi.mock("google-auth-library", () => ({ OAuth2Client: FakeOAuth2Client }));

const { parseGmailCredentials, gmailClientFor, parseGraphCredentials, getGraphAccessToken } =
  await import("./oauth.js");

describe("parseGmailCredentials", () => {
  it("accetta un JSON valido", () => {
    const creds = parseGmailCredentials('{"clientId":"id","clientSecret":"sec","refreshToken":"rt"}');
    expect(creds).toEqual({ clientId: "id", clientSecret: "sec", refreshToken: "rt" });
  });

  it("rifiuta un JSON senza refreshToken", () => {
    expect(() => parseGmailCredentials('{"clientId":"id","clientSecret":"sec"}')).toThrow();
  });

  it("rifiuta un JSON malformato", () => {
    expect(() => parseGmailCredentials("non-json")).toThrow();
  });
});

describe("gmailClientFor", () => {
  it("costruisce un OAuth2Client con refresh token e ritorna il client gmail", () => {
    setCredentials.mockClear();
    const client = gmailClientFor({ clientId: "id", clientSecret: "sec", refreshToken: "rt" });
    expect(setCredentials).toHaveBeenCalledWith({ refresh_token: "rt" });
    expect(mockGmail).toHaveBeenCalledWith(expect.objectContaining({ version: "v1" }));
    expect(client).toEqual({ __client: true });
  });
});

describe("parseGraphCredentials", () => {
  it("accetta un JSON valido (con tenantId)", () => {
    const creds = parseGraphCredentials('{"clientId":"id","clientSecret":"sec","refreshToken":"rt","tenantId":"consumers"}');
    expect(creds).toEqual({ clientId: "id", clientSecret: "sec", refreshToken: "rt", tenantId: "consumers" });
  });

  it("rifiuta un JSON senza tenantId", () => {
    expect(() => parseGraphCredentials('{"clientId":"id","clientSecret":"sec","refreshToken":"rt"}')).toThrow();
  });
});

describe("getGraphAccessToken", () => {
  const okToken = (accessToken: string, expiresIn: number) => ({
    ok: true,
    status: 200,
    json: async () => ({ access_token: accessToken, expires_in: expiresIn }),
  });

  it("chiede il token al token endpoint del tenant col refresh-token grant", async () => {
    const fetchMock = vi.fn().mockResolvedValue(okToken("A1", 3600));
    vi.stubGlobal("fetch", fetchMock);
    const token = await getGraphAccessToken({ clientId: "i", clientSecret: "s", refreshToken: "rt-a", tenantId: "my-tenant" });
    expect(token).toBe("A1");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("/my-tenant/oauth2/v2.0/token");
    expect((init.body as URLSearchParams).get("grant_type")).toBe("refresh_token");
    expect((init.body as URLSearchParams).get("refresh_token")).toBe("rt-a");
    vi.unstubAllGlobals();
  });

  it("mette in cache il token finché non scade (refresh token uguale = 1 sola fetch)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(okToken("A2", 3600));
    vi.stubGlobal("fetch", fetchMock);
    await getGraphAccessToken({ clientId: "i", clientSecret: "s", refreshToken: "rt-cache", tenantId: "t" });
    await getGraphAccessToken({ clientId: "i", clientSecret: "s", refreshToken: "rt-cache", tenantId: "t" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("token scaduto (buffer superato) = rifetch", async () => {
    // expires_in piccolo: col buffer di 60s l'expiresAt è già nel passato -> refetch a ogni chiamata.
    const fetchMock = vi.fn().mockResolvedValue(okToken("A3", 0));
    vi.stubGlobal("fetch", fetchMock);
    await getGraphAccessToken({ clientId: "i", clientSecret: "s", refreshToken: "rt-exp", tenantId: "t" });
    await getGraphAccessToken({ clientId: "i", clientSecret: "s", refreshToken: "rt-exp", tenantId: "t" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it("errore HTTP dal token endpoint = throw", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 400, text: async () => "invalid_grant" }));
    await expect(
      getGraphAccessToken({ clientId: "i", clientSecret: "s", refreshToken: "rt-err", tenantId: "t" }),
    ).rejects.toThrow(/400/);
    vi.unstubAllGlobals();
  });
});
