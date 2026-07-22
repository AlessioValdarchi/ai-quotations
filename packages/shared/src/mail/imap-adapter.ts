import { ImapFlow } from "imapflow";
import type {
  MailProvider,
  MailProviderConfig,
  MailMessageSummary,
  MailMessage,
  MailAttachment,
  DraftInput,
} from "./types.js";

export class ImapMailProvider implements MailProvider {
  constructor(private readonly config: MailProviderConfig) {}

  private createClient(): ImapFlow {
    return new ImapFlow({
      host: this.config.host,
      port: this.config.port,
      secure: this.config.secure,
      auth: this.config.auth,
      logger: false,
    });
  }

  private async withConnection<T>(fn: (client: ImapFlow) => Promise<T>): Promise<T> {
    const client = this.createClient();
    await client.connect();
    try {
      return await fn(client);
    } finally {
      await client.logout();
    }
  }

  private async withMailbox<T>(fn: (client: ImapFlow) => Promise<T>): Promise<T> {
    return this.withConnection(async (client) => {
      const lock = await client.getMailboxLock(this.config.cartella);
      try {
        return await fn(client);
      } finally {
        lock.release();
      }
    });
  }

  private sinceDate(): Date {
    const since = new Date();
    since.setDate(since.getDate() - this.config.lookbackDays);
    return since;
  }

  private matchesWhitelist(address: string): boolean {
    if (this.config.whitelistMittenti.length === 0) return true;
    const lower = address.toLowerCase();
    return this.config.whitelistMittenti.some((pattern) => lower.includes(pattern.toLowerCase()));
  }

  async listUnread(): Promise<MailMessageSummary[]> {
    return this.withMailbox(async (client) => {
      const uids = await client.search({ since: this.sinceDate(), seen: false }, { uid: true });
      if (!uids || uids.length === 0) return [];

      const summaries: MailMessageSummary[] = [];
      for await (const msg of client.fetch(uids, { envelope: true }, { uid: true })) {
        const from = msg.envelope?.from?.[0];
        if (!from?.address) continue;
        if (!this.matchesWhitelist(from.address)) continue;
        summaries.push({
          id: String(msg.uid),
          messageId: msg.envelope?.messageId ?? "",
          from: { name: from.name ?? undefined, address: from.address },
          subject: msg.envelope?.subject ?? undefined,
          date: msg.envelope?.date ?? new Date(),
        });
      }
      return summaries;
    });
  }

  async fetchMessage(_id: string): Promise<MailMessage> {
    throw new Error("Not implemented (Task 3)");
  }

  async fetchAttachments(_id: string): Promise<MailAttachment[]> {
    throw new Error("Not implemented (Task 3)");
  }

  async createDraft(_input: DraftInput): Promise<{ draftId: string }> {
    throw new Error("Not implemented (Task 4)");
  }

  async addLabel(_id: string, _label: string): Promise<void> {
    throw new Error("Not implemented (Task 4)");
  }
}
