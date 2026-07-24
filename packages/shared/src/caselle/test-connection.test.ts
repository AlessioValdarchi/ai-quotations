import { describe, it, expect, vi, beforeEach } from "vitest";

const imapClient = {
  connect: vi.fn(),
  mailboxOpen: vi.fn(),
  logout: vi.fn(),
};
const smtpTransport = { verify: vi.fn() };

vi.mock("imapflow", () => ({ ImapFlow: vi.fn(() => imapClient) }));
vi.mock("nodemailer", () => ({
  default: { createTransport: vi.fn(() => smtpTransport) },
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

  it("reports both checks as unsupported for non-imap providers, without hitting the network", async () => {
    const res = await testCasellaConnection({ ...imapInput, provider: "gmail" });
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
});
