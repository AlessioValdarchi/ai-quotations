import { describe, it, expect, vi, beforeEach } from "vitest";

const imapClient = {
  connect: vi.fn(),
  mailboxOpen: vi.fn(),
  logout: vi.fn(),
};
const smtpTransport = { verify: vi.fn() };
const gmailUsers = { getProfile: vi.fn() };

vi.mock("imapflow", () => ({ ImapFlow: vi.fn(() => imapClient) }));
vi.mock("nodemailer", () => ({
  default: { createTransport: vi.fn(() => smtpTransport) },
}));
vi.mock("../mail/oauth.js", () => ({
  gmailClientFor: vi.fn(() => ({ users: gmailUsers })),
  parseGmailCredentials: (json: string) => JSON.parse(json),
}));

const { testCasellaConnection } = await import("./test-connection.js");

const imapInput = {
  provider: "imap" as const,
  host: "imap.x.it",
  port: 993,
  secure: true,
  cartella: "INBOX",
  user: "a@b.it",
  pass: "read-pw",
};

describe("testCasellaConnection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    imapClient.connect.mockResolvedValue(undefined);
    imapClient.mailboxOpen.mockResolvedValue({});
    imapClient.logout.mockResolvedValue(undefined);
    smtpTransport.verify.mockResolvedValue(true);
  });

  it("reports both checks as unsupported for microsoft provider, without hitting the network", async () => {
    const res = await testCasellaConnection({ ...imapInput, provider: "microsoft" });
    expect(res.read.ok).toBe(false);
    expect(res.send.ok).toBe(false);
    expect(imapClient.connect).not.toHaveBeenCalled();
    expect(smtpTransport.verify).not.toHaveBeenCalled();
  });

  it("read ok when IMAP connects and opens the folder", async () => {
    const res = await testCasellaConnection(imapInput);
    expect(res.read.ok).toBe(true);
    expect(imapClient.mailboxOpen).toHaveBeenCalledWith("INBOX");
  });

  it("send fails explicitly when SMTP params are missing (plan criterion), read still attempted", async () => {
    const res = await testCasellaConnection(imapInput);
    expect(res.read.ok).toBe(true);
    expect(res.send.ok).toBe(false);
    expect(res.send.error).toMatch(/SMTP/i);
    expect(smtpTransport.verify).not.toHaveBeenCalled();
  });

  it("send ok when SMTP params present and verify() succeeds", async () => {
    const res = await testCasellaConnection({
      ...imapInput,
      smtpHost: "smtp.x.it",
      smtpPort: 465,
      smtpSecure: true,
      smtpUser: "a@b.it",
      smtpPass: "smtp-pw",
    });
    expect(res.send.ok).toBe(true);
    expect(smtpTransport.verify).toHaveBeenCalledTimes(1);
  });

  it("captures the read error instead of throwing when IMAP connect fails", async () => {
    imapClient.connect.mockRejectedValue(new Error("auth failed"));
    const res = await testCasellaConnection(imapInput);
    expect(res.read.ok).toBe(false);
    expect(res.read.error).toContain("auth failed");
  });

  it("provider gmail: read ok se getProfile risponde", async () => {
    gmailUsers.getProfile.mockResolvedValue({ data: { emailAddress: "x@gmail.com" } });
    const res = await testCasellaConnection({
      provider: "gmail",
      user: "x@gmail.com",
      pass: '{"clientId":"i","clientSecret":"s","refreshToken":"r"}',
    } as never);
    expect(res.read.ok).toBe(true);
    // send.ok = read.ok (nessun probe drafts.create/delete, vedi commento in test-connection.ts)
    expect(res.send.ok).toBe(true);
  });

  it("provider gmail: read fallisce senza throw se getProfile rifiuta (credenziali invalide)", async () => {
    gmailUsers.getProfile.mockRejectedValue(new Error("invalid_grant"));
    const res = await testCasellaConnection({
      provider: "gmail",
      user: "x@gmail.com",
      pass: '{"clientId":"i","clientSecret":"s","refreshToken":"r"}',
    } as never);
    expect(res.read.ok).toBe(false);
    expect(res.read.error).toContain("invalid_grant");
    expect(res.send.ok).toBe(false);
  });

  it("provider gmail: read fallisce senza throw se pass non è JSON valido", async () => {
    const res = await testCasellaConnection({ provider: "gmail", user: "x@gmail.com", pass: "not-json" } as never);
    expect(res.read.ok).toBe(false);
    expect(gmailUsers.getProfile).not.toHaveBeenCalled();
  });
});
