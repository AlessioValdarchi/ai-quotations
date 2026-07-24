import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import nodemailer from "nodemailer";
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

  private toAddressList(header: unknown): { name?: string; address: string }[] {
    if (!header || typeof header !== "object") return [];
    const objs = Array.isArray(header) ? header : [header];
    const values = objs.flatMap((obj) => {
      const o = obj as { value?: { name?: string; address?: string }[] };
      return Array.isArray(o.value) ? o.value : [];
    });
    return values
      .filter((a): a is { name?: string; address: string } => !!a.address)
      .map((a) => ({ name: a.name, address: a.address }));
  }

  private async parseSource(id: string, client: ImapFlow) {
    const msg = await client.fetchOne(id, { source: true }, { uid: true });
    if (!msg || !msg.source) {
      throw new Error(`Messaggio UID ${id} non trovato`);
    }
    return simpleParser(msg.source);
  }

  async fetchMessage(id: string): Promise<MailMessage> {
    return this.withMailbox(async (client) => {
      const parsed = await this.parseSource(id, client);
      const fromList = this.toAddressList(parsed.from);
      return {
        id,
        messageId: parsed.messageId ?? "",
        from: fromList[0] ?? { address: "" },
        to: this.toAddressList(parsed.to),
        subject: parsed.subject,
        date: parsed.date ?? new Date(),
        text: parsed.text,
        html: parsed.html || undefined,
        attachments: parsed.attachments.map((a) => ({
          filename: a.filename,
          contentType: a.contentType,
          size: a.size,
        })),
      };
    });
  }

  async fetchAttachments(id: string): Promise<MailAttachment[]> {
    return this.withMailbox(async (client) => {
      const parsed = await this.parseSource(id, client);
      return parsed.attachments.map((a) => ({
        filename: a.filename,
        contentType: a.contentType,
        content: a.content,
      }));
    });
  }

  // Compone il MIME (multipart, UTF-8, oggetto RFC2047, allegati) con nodemailer usando
  // SOLO "streamTransport" locale — nessun transport SMTP reale, nessun invio (regola
  // d'oro 2). Serve unicamente a costruire correttamente i byte del messaggio da salvare
  // come bozza IMAP via APPEND.
  private async buildMimeMessage(input: DraftInput): Promise<string> {
    const transporter = nodemailer.createTransport({ streamTransport: true, buffer: true });
    const info = await transporter.sendMail({
      from: this.config.auth.user,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
      attachments: input.attachments.map((a) => ({
        filename: a.filename,
        content: a.content,
        contentType: a.contentType,
      })),
    });
    return (info.message as Buffer).toString();
  }

  async createDraft(input: DraftInput): Promise<{ draftId: string }> {
    return this.withConnection(async (client) => {
      const message = await this.buildMimeMessage(input);
      const result = await client.append(this.config.cartellaDrafts, message, ["\\Draft"]);
      if (!result || !result.uid) {
        throw new Error("Creazione bozza fallita: append non ha restituito un UID");
      }
      return { draftId: String(result.uid) };
    });
  }

  async deleteDraft(id: string): Promise<void> {
    await this.withConnection(async (client) => {
      const lock = await client.getMailboxLock(this.config.cartellaDrafts);
      try {
        await client.messageDelete(String(id), { uid: true });
      } finally {
        lock.release();
      }
    });
  }

  async addLabel(id: string, label: string): Promise<void> {
    await this.withMailbox(async (client) => {
      await client.messageFlagsAdd(id, [label], { uid: true });
    });
  }
}
