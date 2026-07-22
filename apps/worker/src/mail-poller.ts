import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { ImapMailProvider, type MailProviderConfig } from "@ai-quotations/shared/mail";
import { decryptCredentials } from "./decrypt-credentials.js";
import type { CaselleRow, PollerDb } from "./mail-poller-db.js";

async function withRetry<T>(
  fn: () => Promise<T>,
  attempts = 3,
  delayMs = 500,
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (i < attempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, delayMs * (i + 1)));
      }
    }
  }
  throw lastError;
}

function buildProviderConfig(casella: CaselleRow): MailProviderConfig {
  if (!casella.host || !casella.port) {
    throw new Error(
      `Casella "${casella.nome}" (id ${casella.id}): host/port mancanti (richiesti per provider IMAP)`,
    );
  }
  return {
    host: casella.host,
    port: casella.port,
    secure: casella.secure,
    auth: {
      user: casella.indirizzo,
      pass: decryptCredentials(casella.credenzialiCifrate),
    },
    cartella: casella.cartella,
    lookbackDays: casella.lookbackDays,
    whitelistMittenti: casella.whitelistMittenti,
  };
}

async function pollCasella(
  pollerDb: PollerDb,
  casella: CaselleRow,
  attachmentsDir: string,
): Promise<void> {
  const config = buildProviderConfig(casella);
  const provider = new ImapMailProvider(config);

  const summaries = await withRetry(() => provider.listUnread());

  for (const summary of summaries) {
    const full = await withRetry(() => provider.fetchMessage(summary.id));

    const inserted = await pollerDb.insertEmailIfNew({
      casellaId: casella.id,
      messageId: full.messageId,
      mittente: full.from.address,
      oggetto: full.subject,
      corpo: full.text ?? full.html,
      dataRicezione: full.date,
    });

    if (!inserted) continue; // già processata (dedup per casella+message_id)

    const attachments = await withRetry(() => provider.fetchAttachments(summary.id));
    for (const attachment of attachments) {
      const dir = path.join(attachmentsDir, String(casella.id), String(inserted.id));
      await mkdir(dir, { recursive: true });
      const filename = attachment.filename ?? `allegato-${Date.now()}`;
      const filePath = path.join(dir, filename);
      await writeFile(filePath, attachment.content);

      await pollerDb.insertAllegato({
        emailId: inserted.id,
        filename: attachment.filename,
        contentType: attachment.contentType,
        size: attachment.content.length,
        path: filePath,
      });
    }
  }
}

export async function pollAllCaselle(
  pollerDb: PollerDb,
  attachmentsDir: string,
): Promise<void> {
  const caselle = await pollerDb.getActiveCaselle();

  for (const casella of caselle) {
    try {
      await pollCasella(pollerDb, casella, attachmentsDir);
    } catch (err) {
      console.error(`Casella "${casella.nome}" (id ${casella.id}) fallita, salto:`, err);
    }
  }
}
