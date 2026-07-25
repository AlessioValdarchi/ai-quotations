import { describe, it, expect, vi } from "vitest";
import type { OutgoingEmail } from "./types";

const graphFetch = vi.fn();
vi.mock("@ai-quotations/shared/mail", () => ({
  getGraphAccessToken: async () => "TOKEN",
  graphFetch: (...args: unknown[]) => graphFetch(...args),
  buildGraphMessage: (m: unknown) => ({ __message: m }),
}));

const { GraphMailSender } = await import("./graph-sender.js");

const msg: OutgoingEmail = { from: "noi@x.it", to: "a@b.it", subject: "S", text: "T", attachments: [] };

describe("GraphMailSender.send", () => {
  it("crea il messaggio, lo invia per id e ritorna l'internetMessageId reale", async () => {
    graphFetch
      .mockResolvedValueOnce({ id: "AAA", internetMessageId: "<real@outlook.com>" }) // create
      .mockResolvedValueOnce(undefined); // send (202, no body)

    const sender = new GraphMailSender({ clientId: "i", clientSecret: "s", refreshToken: "rt", tenantId: "consumers" });
    const res = await sender.send(msg);

    expect(graphFetch).toHaveBeenNthCalledWith(1, "TOKEN", "POST", "/me/messages", expect.anything());
    expect(graphFetch).toHaveBeenNthCalledWith(2, "TOKEN", "POST", "/me/messages/AAA/send");
    expect(res.messageId).toBe("<real@outlook.com>");
  });

  it("fallback all'id se manca internetMessageId", async () => {
    graphFetch.mockReset();
    graphFetch.mockResolvedValueOnce({ id: "BBB" }).mockResolvedValueOnce(undefined);
    const sender = new GraphMailSender({ clientId: "i", clientSecret: "s", refreshToken: "rt", tenantId: "t" });
    const res = await sender.send(msg);
    expect(res.messageId).toBe("BBB");
  });
});
