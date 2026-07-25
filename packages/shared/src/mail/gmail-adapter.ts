import { type gmail_v1 } from "@googleapis/gmail";
import { gmailClientFor, type GmailCredentials } from "./oauth.js";
import { buildMimeMessage } from "./mime.js";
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

// Un address-list header ("A <a@x>, B <b@y>") -> MailAddress[]. Split naive sulle virgole:
// i display name di test raramente contengono virgole. ponytail: naive split, parser RFC5322 se servisse.
function parseAddressList(raw: string | undefined): MailAddress[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map(parseAddress);
}

// Una parte è un allegato se ha un filename non vuoto (inline o via attachmentId).
function attachmentFilename(part: gmail_v1.Schema$MessagePart): string | undefined {
  return part.filename || undefined;
}

export class GmailMailProvider implements MailProvider {
  private readonly gmail: gmail_v1.Gmail;
  constructor(creds: GmailCredentials, private readonly opts: GmailProviderOptions) {
    this.gmail = gmailClientFor(creds);
  }

  private buildQuery(): string {
    const parts = [`is:unread`, `newer_than:${this.opts.lookbackDays}d`];
    if (this.opts.cartella) {
      parts.push(`label:${this.opts.cartella}`);
    }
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
      .filter((p) => attachmentFilename(p) !== undefined)
      .map((p) => ({ filename: attachmentFilename(p), contentType: p.mimeType ?? "application/octet-stream", size: p.body?.size ?? 0 }));
    const dateRaw = header(h, "Date");
    return {
      id,
      messageId: header(h, "Message-ID") ?? id,
      from: parseAddress(header(h, "From")),
      to: parseAddressList(header(h, "To")),
      subject: header(h, "Subject"),
      date: dateRaw ? new Date(dateRaw) : new Date(),
      text,
      html,
      attachments,
    };
  }

  async fetchAttachments(id: string): Promise<MailAttachment[]> {
    const msg = await this.gmail.users.messages.get({ userId: "me", id, format: "full" });
    const flat = flattenParts(msg.data.payload).filter((p) => attachmentFilename(p) !== undefined);
    const out: MailAttachment[] = [];
    for (const part of flat) {
      // Allegato via riferimento (attachmentId) -> download; altrimenti inline (body.data).
      const data = part.body?.attachmentId
        ? (await this.gmail.users.messages.attachments.get({ userId: "me", messageId: id, id: part.body.attachmentId })).data.data
        : part.body?.data;
      out.push({
        filename: attachmentFilename(part),
        contentType: part.mimeType ?? "application/octet-stream",
        content: Buffer.from(data ?? "", "base64url"),
      });
    }
    return out;
  }

  async createDraft(input: DraftInput): Promise<{ draftId: string }> {
    const mime = await buildMimeMessage(input);
    const res = await this.gmail.users.drafts.create({
      userId: "me",
      requestBody: { message: { raw: mime.toString("base64url") } },
    });
    return { draftId: res.data.id! };
  }

  async deleteDraft(id: string): Promise<void> {
    await this.gmail.users.drafts.delete({ userId: "me", id });
  }

  // Gmail non ha il flag IMAP \Seen: "letto" = rimozione della label UNREAD.
  async addLabel(id: string, label: string): Promise<void> {
    if (label !== "\\Seen") throw new Error(`Label non supportata da Gmail: ${label}`);
    await this.gmail.users.messages.modify({ userId: "me", id, requestBody: { removeLabelIds: ["UNREAD"] } });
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
