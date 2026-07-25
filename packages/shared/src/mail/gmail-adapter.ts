import { type gmail_v1 } from "@googleapis/gmail";
import { gmailClientFor, type GmailCredentials } from "./oauth.js";
import type {
  MailProvider,
  MailMessage,
  MailMessageSummary,
  MailAttachment,
  MailAddress,
  DraftInput,
} from "./types.js";

export interface GmailProviderOptions {
  cartella?: string;
  cartellaDrafts?: string;
  lookbackDays: number;
  whitelistMittenti: string[];
}

// "Mario Rossi <mario@x.it>" | "mario@x.it" -> MailAddress
function parseAddress(raw: string | undefined): MailAddress {
  if (!raw) return { address: "" };
  const m = raw.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1] || undefined, address: m[2].trim() };
  return { address: raw.trim() };
}

function header(headers: gmail_v1.Schema$MessagePartHeader[] | undefined, name: string): string | undefined {
  return headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? undefined;
}

export class GmailMailProvider implements MailProvider {
  private readonly gmail: gmail_v1.Gmail;
  constructor(creds: GmailCredentials, private readonly opts: GmailProviderOptions) {
    this.gmail = gmailClientFor(creds);
  }

  private buildQuery(): string {
    const parts = [`is:unread`, `newer_than:${this.opts.lookbackDays}d`];
    if (this.opts.whitelistMittenti.length > 0) {
      parts.push(`from:(${this.opts.whitelistMittenti.join(" OR ")})`);
    }
    return parts.join(" ");
  }

  async listUnread(): Promise<MailMessageSummary[]> {
    const list = await this.gmail.users.messages.list({ userId: "me", q: this.buildQuery() });
    const ids = (list.data.messages ?? []).map((m) => m.id!).filter(Boolean);
    const summaries: MailMessageSummary[] = [];
    for (const id of ids) {
      const msg = await this.gmail.users.messages.get({
        userId: "me",
        id,
        format: "metadata",
        metadataHeaders: ["Message-ID", "From", "Subject", "Date"],
      });
      const h = msg.data.payload?.headers;
      const dateRaw = header(h, "Date");
      summaries.push({
        id,
        messageId: header(h, "Message-ID") ?? id,
        from: parseAddress(header(h, "From")),
        subject: header(h, "Subject"),
        date: dateRaw ? new Date(dateRaw) : new Date(),
      });
    }
    return summaries;
  }

  async fetchMessage(id: string): Promise<MailMessage> {
    const msg = await this.gmail.users.messages.get({ userId: "me", id, format: "full" });
    const payload = msg.data.payload;
    const h = payload?.headers;
    const flat = flattenParts(payload);
    const text = decodePart(flat.find((p) => p.mimeType === "text/plain"));
    const html = decodePart(flat.find((p) => p.mimeType === "text/html"));
    const attachments = flat
      .filter((p) => p.body?.attachmentId)
      .map((p) => ({ filename: p.filename ?? undefined, contentType: p.mimeType ?? "application/octet-stream", size: p.body?.size ?? 0 }));
    const dateRaw = header(h, "Date");
    return {
      id,
      messageId: header(h, "Message-ID") ?? id,
      from: parseAddress(header(h, "From")),
      to: header(h, "To") ? [parseAddress(header(h, "To"))] : [],
      subject: header(h, "Subject"),
      date: dateRaw ? new Date(dateRaw) : new Date(),
      text,
      html,
      attachments,
    };
  }

  async fetchAttachments(id: string): Promise<MailAttachment[]> {
    const msg = await this.gmail.users.messages.get({ userId: "me", id, format: "full" });
    const flat = flattenParts(msg.data.payload).filter((p) => p.body?.attachmentId);
    const out: MailAttachment[] = [];
    for (const part of flat) {
      const att = await this.gmail.users.messages.attachments.get({
        userId: "me",
        messageId: id,
        id: part.body!.attachmentId!,
      });
      out.push({
        filename: part.filename ?? undefined,
        contentType: part.mimeType ?? "application/octet-stream",
        content: Buffer.from(att.data.data ?? "", "base64url"),
      });
    }
    return out;
  }

  // createDraft/deleteDraft/addLabel: Task 3.
  async createDraft(_input: DraftInput): Promise<{ draftId: string }> {
    throw new Error("not implemented (Task 3)");
  }
  async deleteDraft(_id: string): Promise<void> {
    throw new Error("not implemented (Task 3)");
  }
  async addLabel(_id: string, _label: string): Promise<void> {
    throw new Error("not implemented (Task 3)");
  }
}

// Appiattisce l'albero delle parti MIME di Gmail.
function flattenParts(payload: gmail_v1.Schema$MessagePart | undefined): gmail_v1.Schema$MessagePart[] {
  if (!payload) return [];
  const out: gmail_v1.Schema$MessagePart[] = [payload];
  for (const part of payload.parts ?? []) out.push(...flattenParts(part));
  return out;
}

function decodePart(part: gmail_v1.Schema$MessagePart | undefined): string | undefined {
  const data = part?.body?.data;
  return data ? Buffer.from(data, "base64url").toString("utf8") : undefined;
}
