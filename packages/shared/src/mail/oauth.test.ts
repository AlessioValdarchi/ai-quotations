import { describe, it, expect, vi } from "vitest";

const mockGmail = vi.fn(() => ({ __client: true }));
vi.mock("@googleapis/gmail", () => ({ gmail: mockGmail }));

const setCredentials = vi.fn();
class FakeOAuth2Client {
  constructor(public opts: unknown) {}
  setCredentials = setCredentials;
}
vi.mock("google-auth-library", () => ({ OAuth2Client: FakeOAuth2Client }));

const { parseGmailCredentials, gmailClientFor } = await import("./oauth.js");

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
