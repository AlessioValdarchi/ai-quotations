# MailProvider + Adapter IMAP (T1.1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Introduce a `MailProvider` interface (common contract for future Gmail/Graph adapters) and its first concrete implementation over IMAP (imapflow + mailparser), respecting per-mailbox filters (lookback_days, whitelist mittenti, cartella).

**Architecture:** New subpath package `packages/shared/src/mail/` (types.ts + imap-adapter.ts + index.ts), mirroring the existing `@ai-quotations/shared/db` subpath pattern. `apps/worker` will consume this in a later task (T1.4) — this plan does not wire it into the worker yet.

**Tech Stack:** `imapflow` (IMAP client), `mailparser` (RFC822 parsing), `zod` (schema validation), Vitest (mocked unit tests).

## Global Constraints

- Spec: `docs/superpowers/specs/2026-07-22-mailprovider-imap-design.md`
- Location: `packages/shared/src/mail/`, exported as subpath `@ai-quotations/shared/mail` (do not export from `.` root — keeps `imapflow`/`mailparser` out of the web bundle).
- `id` in every `MailProvider` method = **IMAP UID stringified**, never the RFC822 Message-ID. Message-ID is a separate field (`messageId`) carried on `MailMessageSummary`/`MailMessage`, used later for DB dedup (T1.4) — not for addressing IMAP operations.
- `ImapMailProvider` is constructed with an **already-decrypted** config (host/port/secure/auth + cartella/lookbackDays/whitelistMittenti). Decrypting `caselle_email.credenziali_cifrate` and wiring DB rows to this config is out of scope (T1.4/T5.x).
- Filters applied at fetch level, never after download (regola d'oro 6): cartella opened before search; `SINCE` computed from `lookbackDays` (note: IMAP `SINCE` has day granularity, not hour — protocol limitation, not a bug); whitelist mittenti filtered client-side after an unseen+since server-side search (whitelist empty = no filtering).
- Error handling: methods `throw` on connection/auth/parse errors. No `Result<T,E>` wrapper.
- `createDraft` NEVER sends email — only `IMAPFlow.append()` with flag `\Draft` into the `Drafts` mailbox (regola d'oro 2: sending is never autonomous, not implemented in this iteration).
- `addLabel` is a generic IMAP keyword/flag via `messageFlagsAdd` — not a Gmail-specific label (that nuance belongs to the Gmail API adapter, T1.2).
- Live verification against a real mailbox is a manual script reading credentials **only from env** (`GMAIL_TEST_EMAIL`, `GMAIL_TEST_APP_PASSWORD`), never hardcoded, never committed. It is NOT part of `pnpm -r test:run`.

---

### Task 1: Dependencies, Zod types, MailProvider interface

**Files:**
- Modify: `packages/shared/package.json`
- Create: `packages/shared/src/mail/types.ts`
- Test: `packages/shared/src/mail/types.test.ts`

**Interfaces:**
- Produces: `MailAddressSchema`, `MailMessageSummarySchema`, `MailMessageSchema`, `MailAttachmentSchema`, `DraftInputSchema`, `MailProviderConfigSchema` (Zod schemas) and their inferred types `MailAddress`, `MailMessageSummary`, `MailMessage`, `MailAttachment`, `DraftInput`, `MailProviderConfig`; the `MailProvider` TypeScript interface with methods `listUnread(): Promise<MailMessageSummary[]>`, `fetchMessage(id: string): Promise<MailMessage>`, `fetchAttachments(id: string): Promise<MailAttachment[]>`, `createDraft(input: DraftInput): Promise<{ draftId: string }>`, `addLabel(id: string, label: string): Promise<void>`.

- [ ] **Step 1: Add dependencies and subpath export to package.json**

Edit `packages/shared/package.json`:

```json
{
  "name": "@ai-quotations/shared",
  "version": "0.1.0",
  "type": "module",
  "main": "./src/index.ts",
  "exports": {
    ".": "./src/index.ts",
    "./db": "./src/db/index.ts",
    "./mail": "./src/mail/index.ts"
  },
  "scripts": {
    "test": "vitest",
    "test:run": "vitest run",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "node --import tsx src/db/migrate.ts",
    "db:seed": "node --import tsx src/db/seed.ts",
    "mail:verify-live": "node --import tsx src/mail/verify-live.ts"
  },
  "dependencies": {
    "drizzle-orm": "^0.36.0",
    "imapflow": "^1.4.7",
    "mailparser": "^3.9.14",
    "pg": "^8.13.0",
    "zod": "^3.24.0"
  },
  "devDependencies": {
    "@types/mailparser": "^3.4.6",
    "@types/pg": "^8.11.0",
    "drizzle-kit": "^0.28.0",
    "tsx": "^4.17.0",
    "vitest": "^2.0.0"
  }
}
```

- [ ] **Step 2: Install dependencies**

Run: `cd packages/shared && pnpm install` (from repo root: `pnpm install`)
Expected: install succeeds, `imapflow`, `mailparser`, `@types/mailparser` appear under `node_modules`.

- [ ] **Step 3: Write the failing test for types.ts**

Create `packages/shared/src/mail/types.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import {
  MailMessageSummarySchema,
  MailMessageSchema,
  MailAttachmentSchema,
  DraftInputSchema,
  MailProviderConfigSchema,
} from "./types.js";

describe("mail Zod schemas", () => {
  it("MailMessageSummarySchema validates a minimal summary", () => {
    const result = MailMessageSummarySchema.parse({
      id: "42",
      messageId: "<abc@example.com>",
      from: { address: "cliente@example.com" },
      subject: "Preventivo trattore",
      date: new Date("2026-07-20T10:00:00Z"),
    });
    expect(result.id).toBe("42");
    expect(result.from.address).toBe("cliente@example.com");
  });

  it("MailMessageSummarySchema rejects missing from.address", () => {
    expect(() =>
      MailMessageSummarySchema.parse({
        id: "42",
        messageId: "<abc@example.com>",
        from: {},
        date: new Date(),
      }),
    ).toThrow();
  });

  it("MailMessageSchema extends summary with text/html/attachments", () => {
    const result = MailMessageSchema.parse({
      id: "42",
      messageId: "<abc@example.com>",
      from: { address: "cliente@example.com" },
      date: new Date(),
      text: "Vorrei un preventivo",
      attachments: [{ contentType: "image/jpeg", size: 1024 }],
    });
    expect(result.attachments).toHaveLength(1);
    expect(result.to).toEqual([]);
  });

  it("MailAttachmentSchema requires a Buffer content", () => {
    const result = MailAttachmentSchema.parse({
      contentType: "image/jpeg",
      content: Buffer.from("fake-image-bytes"),
    });
    expect(Buffer.isBuffer(result.content)).toBe(true);
  });

  it("DraftInputSchema validates a draft payload", () => {
    const result = DraftInputSchema.parse({
      to: "cliente@example.com",
      subject: "RE: Preventivo",
      text: "In allegato il preventivo richiesto.",
    });
    expect(result.to).toBe("cliente@example.com");
  });

  it("MailProviderConfigSchema defaults cartella/lookbackDays/whitelist", () => {
    const result = MailProviderConfigSchema.parse({
      host: "imap.gmail.com",
      port: 993,
      secure: true,
      auth: { user: "u@example.com", pass: "secret" },
    });
    expect(result.cartella).toBe("INBOX");
    expect(result.lookbackDays).toBe(2);
    expect(result.whitelistMittenti).toEqual([]);
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `cd packages/shared && npx vitest run src/mail/types.test.ts`
Expected: FAIL — `Cannot find module './types.js'` (file does not exist yet).

- [ ] **Step 5: Write types.ts**

Create `packages/shared/src/mail/types.ts`:

```typescript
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

export const DraftInputSchema = z.object({
  to: z.string(),
  subject: z.string(),
  text: z.string(),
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
  lookbackDays: z.number().int().positive().default(2),
  whitelistMittenti: z.array(z.string()).default([]),
});
export type MailProviderConfig = z.infer<typeof MailProviderConfigSchema>;

export interface MailProvider {
  listUnread(): Promise<MailMessageSummary[]>;
  fetchMessage(id: string): Promise<MailMessage>;
  fetchAttachments(id: string): Promise<MailAttachment[]>;
  createDraft(input: DraftInput): Promise<{ draftId: string }>;
  addLabel(id: string, label: string): Promise<void>;
}
```

- [ ] **Step 6: Run test to verify it passes**

Run: `cd packages/shared && npx vitest run src/mail/types.test.ts`
Expected: PASS — 6 tests green.

- [ ] **Step 7: Commit**

```bash
git add packages/shared/package.json packages/shared/src/mail/types.ts packages/shared/src/mail/types.test.ts pnpm-lock.yaml
git commit -m "T1.1 mail types + MailProvider interface (Zod schemas)"
```

---

### Task 2: ImapMailProvider — connection helpers + listUnread

**Files:**
- Create: `packages/shared/src/mail/imap-adapter.ts`
- Test: `packages/shared/src/mail/imap-adapter.test.ts`

**Interfaces:**
- Consumes: `MailProvider`, `MailProviderConfig`, `MailMessageSummary` from `./types.js` (Task 1).
- Produces: `ImapMailProvider` class (partial — `listUnread` only in this task; `fetchMessage`/`fetchAttachments`/`createDraft`/`addLabel` throw `Not implemented` placeholders until Tasks 3–4 fill them in, so the class satisfies `implements MailProvider` from the start).

- [ ] **Step 1: Write the failing test for listUnread**

Create `packages/shared/src/mail/imap-adapter.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockClient = {
  connect: vi.fn().mockResolvedValue(undefined),
  logout: vi.fn().mockResolvedValue(undefined),
  getMailboxLock: vi.fn().mockResolvedValue({ release: vi.fn() }),
  search: vi.fn(),
  fetch: vi.fn(),
  fetchOne: vi.fn(),
  append: vi.fn(),
  messageFlagsAdd: vi.fn(),
};

vi.mock("imapflow", () => ({
  ImapFlow: vi.fn(() => mockClient),
}));

const { ImapMailProvider } = await import("./imap-adapter.js");

function makeProvider(overrides: Partial<{ lookbackDays: number; whitelistMittenti: string[] }> = {}) {
  return new ImapMailProvider({
    host: "imap.test",
    port: 993,
    secure: true,
    auth: { user: "u@example.com", pass: "p" },
    cartella: "INBOX",
    lookbackDays: overrides.lookbackDays ?? 2,
    whitelistMittenti: overrides.whitelistMittenti ?? [],
  });
}

describe("ImapMailProvider.listUnread", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.getMailboxLock.mockResolvedValue({ release: vi.fn() });
  });

  it("searches with SINCE computed from lookbackDays and seen:false", async () => {
    mockClient.search.mockResolvedValue([]);
    const provider = makeProvider({ lookbackDays: 2 });

    await provider.listUnread();

    expect(mockClient.connect).toHaveBeenCalledTimes(1);
    expect(mockClient.getMailboxLock).toHaveBeenCalledWith("INBOX");
    expect(mockClient.search).toHaveBeenCalledTimes(1);
    const [criteria, options] = mockClient.search.mock.calls[0];
    expect(criteria.seen).toBe(false);
    expect(options).toEqual({ uid: true });

    const expectedSince = new Date();
    expectedSince.setDate(expectedSince.getDate() - 2);
    expect(criteria.since.toDateString()).toBe(expectedSince.toDateString());
    expect(mockClient.logout).toHaveBeenCalledTimes(1);
  });

  it("returns empty array without fetching when search finds nothing", async () => {
    mockClient.search.mockResolvedValue([]);
    const provider = makeProvider();

    const result = await provider.listUnread();

    expect(result).toEqual([]);
    expect(mockClient.fetch).not.toHaveBeenCalled();
  });

  it("maps envelope fields into MailMessageSummary", async () => {
    mockClient.search.mockResolvedValue([1]);
    mockClient.fetch.mockImplementation(async function* () {
      yield {
        uid: 1,
        envelope: {
          from: [{ name: "Cliente Rossi", address: "rossi@example.com" }],
          messageId: "<msg-1@example.com>",
          subject: "Preventivo trattore",
          date: new Date("2026-07-20T09:00:00Z"),
        },
      };
    });
    const provider = makeProvider();

    const result = await provider.listUnread();

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: "1",
      messageId: "<msg-1@example.com>",
      from: { name: "Cliente Rossi", address: "rossi@example.com" },
      subject: "Preventivo trattore",
    });
  });

  it("filters out senders not in whitelistMittenti", async () => {
    mockClient.search.mockResolvedValue([1, 2]);
    mockClient.fetch.mockImplementation(async function* () {
      yield {
        uid: 1,
        envelope: { from: [{ address: "ok@fornitore-test.it" }], messageId: "<1>", date: new Date() },
      };
      yield {
        uid: 2,
        envelope: { from: [{ address: "sconosciuto@altrodominio.it" }], messageId: "<2>", date: new Date() },
      };
    });
    const provider = makeProvider({ whitelistMittenti: ["fornitore-test.it"] });

    const result = await provider.listUnread();

    expect(result).toHaveLength(1);
    expect(result[0].from.address).toBe("ok@fornitore-test.it");
  });

  it("does not filter when whitelistMittenti is empty", async () => {
    mockClient.search.mockResolvedValue([1]);
    mockClient.fetch.mockImplementation(async function* () {
      yield {
        uid: 1,
        envelope: { from: [{ address: "chiunque@dominio.it" }], messageId: "<1>", date: new Date() },
      };
    });
    const provider = makeProvider({ whitelistMittenti: [] });

    const result = await provider.listUnread();

    expect(result).toHaveLength(1);
  });

  it("releases the mailbox lock and logs out even if search throws", async () => {
    const release = vi.fn();
    mockClient.getMailboxLock.mockResolvedValue({ release });
    mockClient.search.mockRejectedValue(new Error("network error"));
    const provider = makeProvider();

    await expect(provider.listUnread()).rejects.toThrow("network error");

    expect(release).toHaveBeenCalledTimes(1);
    expect(mockClient.logout).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd packages/shared && npx vitest run src/mail/imap-adapter.test.ts`
Expected: FAIL — `Cannot find module './imap-adapter.js'`.

- [ ] **Step 3: Write imap-adapter.ts (listUnread + connection helpers; other methods as placeholders)**

Create `packages/shared/src/mail/imap-adapter.ts`:

```typescript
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd packages/shared && npx vitest run src/mail/imap-adapter.test.ts`
Expected: PASS — 6 tests green.

- [ ] **Step 5: Commit**

```bash
git add packages/shared/src/mail/imap-adapter.ts packages/shared/src/mail/imap-adapter.test.ts
git commit -m "T1.1 ImapMailProvider: connection helpers + listUnread"
```

---

### Task 3: ImapMailProvider — fetchMessage + fetchAttachments

**Files:**
- Modify: `packages/shared/src/mail/imap-adapter.ts`
- Modify: `packages/shared/src/mail/imap-adapter.test.ts`

**Interfaces:**
- Consumes: `withMailbox`, `MailAddress`, `MailMessage`, `MailAttachment` (Task 2/1).
- Produces: working `fetchMessage(id)` and `fetchAttachments(id)`, both using `mailparser.simpleParser` on the raw source fetched via `client.fetchOne(id, { source: true }, { uid: true })`.

- [ ] **Step 1: Write the failing tests**

Add to `packages/shared/src/mail/imap-adapter.test.ts` (append, keep existing `vi.mock("imapflow", ...)` at top):

```typescript
vi.mock("mailparser", () => ({
  simpleParser: vi.fn(),
}));

const { simpleParser } = await import("mailparser");

describe("ImapMailProvider.fetchMessage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.getMailboxLock.mockResolvedValue({ release: vi.fn() });
  });

  it("parses the raw source with mailparser and maps fields", async () => {
    mockClient.fetchOne.mockResolvedValue({ source: Buffer.from("raw-rfc822") });
    vi.mocked(simpleParser).mockResolvedValue({
      messageId: "<msg-1@example.com>",
      from: { value: [{ name: "Cliente Rossi", address: "rossi@example.com" }] },
      to: { value: [{ address: "preventivi@rivenditore-test.it" }] },
      subject: "Preventivo trattore",
      date: new Date("2026-07-20T09:00:00Z"),
      text: "Vorrei un preventivo",
      html: false,
      attachments: [
        { filename: "foto.jpg", contentType: "image/jpeg", size: 2048, content: Buffer.from("x") },
      ],
    } as never);

    const provider = makeProvider();
    const result = await provider.fetchMessage("1");

    expect(mockClient.fetchOne).toHaveBeenCalledWith("1", { source: true }, { uid: true });
    expect(result.id).toBe("1");
    expect(result.from.address).toBe("rossi@example.com");
    expect(result.to).toEqual([{ name: undefined, address: "preventivi@rivenditore-test.it" }]);
    expect(result.attachments).toEqual([{ filename: "foto.jpg", contentType: "image/jpeg", size: 2048 }]);
  });

  it("throws when the message is not found", async () => {
    mockClient.fetchOne.mockResolvedValue(false);
    const provider = makeProvider();

    await expect(provider.fetchMessage("999")).rejects.toThrow("999");
  });
});

describe("ImapMailProvider.fetchAttachments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.getMailboxLock.mockResolvedValue({ release: vi.fn() });
  });

  it("returns attachment content buffers", async () => {
    mockClient.fetchOne.mockResolvedValue({ source: Buffer.from("raw-rfc822") });
    vi.mocked(simpleParser).mockResolvedValue({
      attachments: [
        { filename: "foto.jpg", contentType: "image/jpeg", content: Buffer.from("bytes") },
      ],
    } as never);

    const provider = makeProvider();
    const result = await provider.fetchAttachments("1");

    expect(result).toHaveLength(1);
    expect(result[0].filename).toBe("foto.jpg");
    expect(Buffer.isBuffer(result[0].content)).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd packages/shared && npx vitest run src/mail/imap-adapter.test.ts`
Expected: FAIL — `fetchMessage`/`fetchAttachments` throw `Not implemented`.

- [ ] **Step 3: Implement fetchMessage and fetchAttachments**

In `packages/shared/src/mail/imap-adapter.ts`, add the import and replace the two placeholder methods:

```typescript
import { simpleParser } from "mailparser";
```

```typescript
  private toAddressList(header: unknown): { name?: string; address: string }[] {
    if (!header || typeof header !== "object") return [];
    const obj = header as { value?: { name?: string; address?: string }[] };
    if (!Array.isArray(obj.value)) return [];
    return obj.value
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
```

`MailMessage`, `MailAttachment` are already imported from `./types.js` in Task 2's version of this file — no import changes needed beyond adding the `mailparser` import above.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd packages/shared && npx vitest run src/mail/imap-adapter.test.ts`
Expected: PASS — all tests green (listUnread tests from Task 2 + new fetchMessage/fetchAttachments tests).

- [ ] **Step 5: Commit**

```bash
git add packages/shared/src/mail/imap-adapter.ts packages/shared/src/mail/imap-adapter.test.ts
git commit -m "T1.1 ImapMailProvider: fetchMessage + fetchAttachments (mailparser)"
```

---

### Task 4: ImapMailProvider — createDraft + addLabel

**Files:**
- Modify: `packages/shared/src/mail/imap-adapter.ts`
- Modify: `packages/shared/src/mail/imap-adapter.test.ts`

**Interfaces:**
- Consumes: `withConnection`, `withMailbox`, `DraftInput` (Task 2/1).
- Produces: working `createDraft(input)` (via `client.append`) and `addLabel(id, label)` (via `client.messageFlagsAdd`).

- [ ] **Step 1: Write the failing tests**

Add to `packages/shared/src/mail/imap-adapter.test.ts`:

```typescript
describe("ImapMailProvider.createDraft", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.getMailboxLock.mockResolvedValue({ release: vi.fn() });
  });

  it("appends to Drafts with the \\Draft flag and returns the UID", async () => {
    mockClient.append.mockResolvedValue({ destination: "Drafts", uid: 42 });
    const provider = makeProvider();

    const result = await provider.createDraft({
      to: "cliente@example.com",
      subject: "RE: Preventivo",
      text: "In allegato il preventivo.",
    });

    expect(result).toEqual({ draftId: "42" });
    expect(mockClient.append).toHaveBeenCalledTimes(1);
    const [mailbox, content, flags] = mockClient.append.mock.calls[0];
    expect(mailbox).toBe("Drafts");
    expect(content).toContain("To: cliente@example.com");
    expect(content).toContain("Subject: RE: Preventivo");
    expect(flags).toEqual(["\\Draft"]);
    // createDraft non deve aprire un lock di mailbox (append lavora su un path a sé)
    expect(mockClient.getMailboxLock).not.toHaveBeenCalled();
  });

  it("throws if append does not return a UID", async () => {
    mockClient.append.mockResolvedValue(false);
    const provider = makeProvider();

    await expect(
      provider.createDraft({ to: "a@b.it", subject: "S", text: "T" }),
    ).rejects.toThrow();
  });
});

describe("ImapMailProvider.addLabel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.getMailboxLock.mockResolvedValue({ release: vi.fn() });
  });

  it("adds the label as an IMAP keyword via messageFlagsAdd", async () => {
    mockClient.messageFlagsAdd.mockResolvedValue(true);
    const provider = makeProvider();

    await provider.addLabel("7", "elaborato-ai");

    expect(mockClient.messageFlagsAdd).toHaveBeenCalledWith("7", ["elaborato-ai"], { uid: true });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd packages/shared && npx vitest run src/mail/imap-adapter.test.ts`
Expected: FAIL — `createDraft`/`addLabel` throw `Not implemented`.

- [ ] **Step 3: Implement createDraft and addLabel**

In `packages/shared/src/mail/imap-adapter.ts`, replace the two remaining placeholder methods:

```typescript
  async createDraft(input: DraftInput): Promise<{ draftId: string }> {
    return this.withConnection(async (client) => {
      const message =
        `From: ${this.config.auth.user}\r\n` +
        `To: ${input.to}\r\n` +
        `Subject: ${input.subject}\r\n` +
        `\r\n${input.text}`;
      const result = await client.append("Drafts", message, ["\\Draft"]);
      if (!result || !result.uid) {
        throw new Error("Creazione bozza fallita: append non ha restituito un UID");
      }
      return { draftId: String(result.uid) };
    });
  }

  async addLabel(id: string, label: string): Promise<void> {
    await this.withMailbox(async (client) => {
      await client.messageFlagsAdd(id, [label], { uid: true });
    });
  }
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd packages/shared && npx vitest run src/mail/imap-adapter.test.ts`
Expected: PASS — all tests green (full suite: listUnread + fetchMessage + fetchAttachments + createDraft + addLabel).

- [ ] **Step 5: Commit**

```bash
git add packages/shared/src/mail/imap-adapter.ts packages/shared/src/mail/imap-adapter.test.ts
git commit -m "T1.1 ImapMailProvider: createDraft + addLabel"
```

---

### Task 5: Barrel export + typecheck

**Files:**
- Create: `packages/shared/src/mail/index.ts`

**Interfaces:**
- Consumes: everything from `./types.js` and `./imap-adapter.js`.
- Produces: `@ai-quotations/shared/mail` subpath resolves to this barrel.

- [ ] **Step 1: Create the barrel**

Create `packages/shared/src/mail/index.ts`:

```typescript
export * from "./types.js";
export { ImapMailProvider } from "./imap-adapter.js";
```

- [ ] **Step 2: Run full shared test suite**

Run: `cd packages/shared && npx vitest run`
Expected: PASS — all test files green (db + mail).

- [ ] **Step 3: Typecheck**

Run: `cd packages/shared && npx tsc --noEmit --types node`
Expected: exit 0, no errors.

- [ ] **Step 4: Commit**

```bash
git add packages/shared/src/mail/index.ts
git commit -m "T1.1 mail barrel export (@ai-quotations/shared/mail)"
```

---

### Task 6: Live verification script + env docs

**Files:**
- Create: `packages/shared/src/mail/verify-live.ts`
- Modify: `.env.example`

**Interfaces:**
- Consumes: `ImapMailProvider` from `./imap-adapter.js`.
- Produces: a manually-run script proving the plan's criterion against a real Gmail mailbox (not part of `pnpm -r test:run`).

- [ ] **Step 1: Document optional env vars**

Edit `.env.example`, append:

```
# Gmail test mailbox (T1.1 live verification only, optional — never a production credential flow)
GMAIL_TEST_EMAIL=
GMAIL_TEST_APP_PASSWORD=
```

- [ ] **Step 2: Write the live verification script**

Create `packages/shared/src/mail/verify-live.ts`:

```typescript
import { ImapMailProvider } from "./imap-adapter.js";

const email = process.env.GMAIL_TEST_EMAIL;
const appPassword = process.env.GMAIL_TEST_APP_PASSWORD;

if (!email || !appPassword) {
  console.error("Impostare GMAIL_TEST_EMAIL e GMAIL_TEST_APP_PASSWORD in .env");
  process.exit(1);
}

const provider = new ImapMailProvider({
  host: "imap.gmail.com",
  port: 993,
  secure: true,
  auth: { user: email, pass: appPassword },
  cartella: "INBOX",
  lookbackDays: 2,
  whitelistMittenti: [],
});

const messages = await provider.listUnread();

console.log(
  `Trovati ${messages.length} messaggi non letti entro la finestra di 2 giorni (lookback_days=2):`,
);
for (const m of messages) {
  console.log(`- [UID ${m.id}] "${m.subject ?? "(nessun oggetto)"}" da ${m.from.address} — ${m.date.toISOString()}`);
}
```

- [ ] **Step 3: Add the npm script (already added in Task 1 package.json edit — verify it's present)**

Check `packages/shared/package.json` contains:
```json
"mail:verify-live": "node --import tsx src/mail/verify-live.ts"
```

- [ ] **Step 4: Run the live verification manually**

Run: `cd packages/shared && pnpm run mail:verify-live`
Expected: no crash; prints a count of unread messages from the last 2 days in the real Gmail inbox (0 is a valid, correct result if the inbox has no recent unread mail — the criterion is "respects the window", not "finds messages"). To positively confirm the window logic, this can optionally be re-run after sending a fresh test email to the mailbox and marking an old email as unread — the old one must NOT appear.

- [ ] **Step 5: Commit**

```bash
git add .env.example packages/shared/src/mail/verify-live.ts
git commit -m "T1.1 live verification script for IMAP adapter (env-only credentials)"
```

---

## Post-plan closing checklist (for whoever runs this)

- [ ] `pnpm -r test:run` — full monorepo suite green
- [ ] `pnpm --filter @ai-quotations/shared run mail:verify-live` — run once against the real Gmail test mailbox, confirm output makes sense
- [ ] Update `PROGRESS.md` with T1.1 closure notes per CLAUDE.md protocol
- [ ] Present CLAUDE.md task-closure summary (files touched, decisions, manual test steps, criterion checklist, risks) and wait for "approvato" before starting T1.2
