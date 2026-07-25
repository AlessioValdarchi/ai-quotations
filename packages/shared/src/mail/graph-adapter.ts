import { getGraphAccessToken, type GraphCredentials } from "./oauth.js";
import type {
  MailProvider,
  MailMessage,
  MailMessageSummary,
  MailAttachment,
  MailAddress,
  MailAttachmentMeta,
  DraftInput,
} from "./types.js";

export interface GraphProviderOptions {
  cartella?: string;
  cartellaDrafts?: string;
  lookbackDays: number;
  whitelistMittenti: string[];
}

// Forme minime delle risposte Graph che tocchiamo (niente SDK -> niente tipi generati, ma niente
// `any`: solo i campi usati).
interface GraphRecipient {
  emailAddress?: { name?: string; address?: string };
}
interface GraphMessage {
  id: string;
  internetMessageId?: string;
  from?: GraphRecipient;
  toRecipients?: GraphRecipient[];
  subject?: string;
  receivedDateTime?: string;
  body?: { contentType?: string; content?: string };
  hasAttachments?: boolean;
}
interface GraphAttachment {
  name?: string;
  contentType?: string;
  size?: number;
  contentBytes?: string;
}
interface GraphList<T> {
  value?: T[];
}

const GRAPH_BASE = "https://graph.microsoft.com/v1.0";

// Chiamata REST Graph autenticata. Ritorna il JSON tipato dal chiamante, undefined per 202/204
// (send/delete non hanno body). Fallisce esplicito sui non-2xx (l'errore risale come errore
// casella: badge "Errore" del pannello, isolamento T1.4/T5.5).
export async function graphFetch<T>(token: string, method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${GRAPH_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    throw new Error(`Graph ${method} ${path} -> ${res.status}: ${await res.text().catch(() => "")}`);
  }
  if (res.status === 202 || res.status === 204) return undefined as T;
  const ct = res.headers.get("content-type") ?? "";
  return (ct.includes("application/json") ? await res.json() : undefined) as T;
}

function toAddress(r: GraphRecipient | undefined): MailAddress {
  const ea = r?.emailAddress;
  return { name: ea?.name || undefined, address: ea?.address ?? "" };
}

// Corpo email Graph -> message JSON per createDraft/sendMail. Esportato: condiviso col sender in
// apps/web (buildGraphMessage) così bozza e invio compongono il messaggio allo stesso modo.
export function buildGraphMessage(input: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments: { filename?: string; content: Buffer; contentType: string }[];
}) {
  const toRecipients = input.to
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((address) => ({ emailAddress: { address } }));
  return {
    subject: input.subject,
    body: { contentType: input.html ? "HTML" : "Text", content: input.html ?? input.text },
    toRecipients,
    attachments: input.attachments.map((a) => ({
      "@odata.type": "#microsoft.graph.fileAttachment",
      name: a.filename ?? "allegato",
      contentType: a.contentType,
      contentBytes: a.content.toString("base64"),
    })),
  };
}

export class GraphMailProvider implements MailProvider {
  constructor(private readonly creds: GraphCredentials, private readonly opts: GraphProviderOptions) {}

  private token(): Promise<string> {
    return getGraphAccessToken(this.creds);
  }

  private buildFilter(): string {
    const since = new Date(Date.now() - this.opts.lookbackDays * 86_400_000).toISOString();
    const parts = [`isRead eq false`, `receivedDateTime ge ${since}`];
    if (this.opts.whitelistMittenti.length > 0) {
      const ors = this.opts.whitelistMittenti.map((a) => `from/emailAddress/address eq '${a}'`).join(" or ");
      parts.push(`(${ors})`);
    }
    return parts.join(" and ");
  }

  async listUnread(): Promise<MailMessageSummary[]> {
    const token = await this.token();
    const folder = this.opts.cartella || "Inbox";
    // encodeURIComponent (spazi -> %20), non URLSearchParams (spazi -> "+"): OData $filter richiede
    // %20, alcuni parser Graph interpretano "+" come letterale.
    const filter = encodeURIComponent(this.buildFilter());
    const select = "id,internetMessageId,from,subject,receivedDateTime";
    const data = await graphFetch<GraphList<GraphMessage>>(
      token,
      "GET",
      `/me/mailFolders/${folder}/messages?$filter=${filter}&$select=${select}&$top=50`,
    );
    return (data.value ?? []).map((m) => ({
      id: m.id,
      messageId: m.internetMessageId ?? m.id,
      from: toAddress(m.from),
      subject: m.subject ?? undefined,
      date: m.receivedDateTime ? new Date(m.receivedDateTime) : new Date(),
    }));
  }

  async fetchMessage(id: string): Promise<MailMessage> {
    const token = await this.token();
    const select = "id,internetMessageId,from,toRecipients,subject,receivedDateTime,body,hasAttachments";
    const m = await graphFetch<GraphMessage>(token, "GET", `/me/messages/${id}?$select=${select}`);
    const isHtml = m.body?.contentType?.toLowerCase() === "html";
    const attachments: MailAttachmentMeta[] = m.hasAttachments ? await this.fetchAttachmentMeta(token, id) : [];
    return {
      id: m.id,
      messageId: m.internetMessageId ?? m.id,
      from: toAddress(m.from),
      to: (m.toRecipients ?? []).map(toAddress),
      subject: m.subject ?? undefined,
      date: m.receivedDateTime ? new Date(m.receivedDateTime) : new Date(),
      text: isHtml ? undefined : m.body?.content,
      html: isHtml ? m.body?.content : undefined,
      attachments,
    };
  }

  // Metadati allegati senza scaricare i byte ($select esclude contentBytes) — parità con Gmail/IMAP,
  // che espongono i meta in fetchMessage; i byte arrivano solo da fetchAttachments.
  private async fetchAttachmentMeta(token: string, id: string): Promise<MailAttachmentMeta[]> {
    const data = await graphFetch<GraphList<GraphAttachment>>(
      token,
      "GET",
      `/me/messages/${id}/attachments?$select=name,contentType,size`,
    );
    return (data.value ?? []).map((a) => ({
      filename: a.name ?? undefined,
      contentType: a.contentType ?? "application/octet-stream",
      size: a.size ?? 0,
    }));
  }

  async fetchAttachments(id: string): Promise<MailAttachment[]> {
    const token = await this.token();
    const data = await graphFetch<GraphList<GraphAttachment>>(token, "GET", `/me/messages/${id}/attachments`);
    // Solo fileAttachment ha contentBytes; itemAttachment/referenceAttachment (email inoltrate,
    // link cloud) non hanno byte scaricabili qui -> saltati.
    return (data.value ?? [])
      .filter((a): a is GraphAttachment & { contentBytes: string } => typeof a.contentBytes === "string")
      .map((a) => ({
        filename: a.name ?? undefined,
        contentType: a.contentType ?? "application/octet-stream",
        content: Buffer.from(a.contentBytes, "base64"),
      }));
  }

  async createDraft(input: DraftInput): Promise<{ draftId: string }> {
    const token = await this.token();
    const created = await graphFetch<GraphMessage>(token, "POST", "/me/messages", buildGraphMessage(input));
    return { draftId: created.id };
  }

  async deleteDraft(id: string): Promise<void> {
    await graphFetch<void>(await this.token(), "DELETE", `/me/messages/${id}`);
  }

  // Graph non ha il flag IMAP \Seen: "letto" = PATCH isRead:true sul messaggio.
  async addLabel(id: string, label: string): Promise<void> {
    if (label !== "\\Seen") throw new Error(`Label non supportata da Graph: ${label}`);
    await graphFetch<void>(await this.token(), "PATCH", `/me/messages/${id}`, { isRead: true });
  }
}
