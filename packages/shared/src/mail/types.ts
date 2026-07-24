import { z } from "zod";

export const MailAddressSchema = z.object({
  name: z.string().optional(),
  address: z.string(),
});
export type MailAddress = z.infer<typeof MailAddressSchema>;

export const MailAttachmentMetaSchema = z.object({
  filename: z.string().optional(),
  contentType: z.string(),
  size: z.number(),
});
export type MailAttachmentMeta = z.infer<typeof MailAttachmentMetaSchema>;

export const MailMessageSummarySchema = z.object({
  id: z.string(),
  messageId: z.string(),
  from: MailAddressSchema,
  subject: z.string().optional(),
  date: z.date(),
});
export type MailMessageSummary = z.infer<typeof MailMessageSummarySchema>;

export const MailMessageSchema = MailMessageSummarySchema.extend({
  to: z.array(MailAddressSchema).default([]),
  text: z.string().optional(),
  html: z.string().optional(),
  attachments: z.array(MailAttachmentMetaSchema).default([]),
});
export type MailMessage = z.infer<typeof MailMessageSchema>;

export const MailAttachmentSchema = z.object({
  filename: z.string().optional(),
  contentType: z.string(),
  content: z.instanceof(Buffer),
});
export type MailAttachment = z.infer<typeof MailAttachmentSchema>;

export const DraftAttachmentSchema = z.object({
  filename: z.string(),
  content: z.instanceof(Buffer),
  contentType: z.string(),
});
export type DraftAttachment = z.infer<typeof DraftAttachmentSchema>;

export const DraftInputSchema = z.object({
  to: z.string(),
  subject: z.string(),
  text: z.string(),
  html: z.string().optional(),
  attachments: z.array(DraftAttachmentSchema).default([]),
});
export type DraftInput = z.infer<typeof DraftInputSchema>;

export const MailProviderConfigSchema = z.object({
  host: z.string(),
  port: z.number(),
  secure: z.boolean(),
  auth: z.object({
    user: z.string(),
    pass: z.string(),
  }),
  cartella: z.string().default("INBOX"),
  // Gmail usa "[Gmail]/Drafts", altri server IMAP variano — configurabile per casella.
  cartellaDrafts: z.string().default("Drafts"),
  lookbackDays: z.number().int().positive().default(2),
  whitelistMittenti: z.array(z.string()).default([]),
});
export type MailProviderConfig = z.infer<typeof MailProviderConfigSchema>;

export interface MailProvider {
  listUnread(): Promise<MailMessageSummary[]>;
  fetchMessage(id: string): Promise<MailMessage>;
  fetchAttachments(id: string): Promise<MailAttachment[]>;
  createDraft(input: DraftInput): Promise<{ draftId: string }>;
  // Rimuove una bozza dai Drafts (T5.3: sostituzione su modifica, rimozione su eliminazione).
  deleteDraft(id: string): Promise<void>;
  addLabel(id: string, label: string): Promise<void>;
}
