import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { withRetry } from "@ai-quotations/shared";
import { ImapMailProvider, type MailProviderConfig } from "@ai-quotations/shared/mail";
import { classifyEmail, QUOTE_CLASSES } from "@ai-quotations/shared/classifier";
import { processQuoteEmail } from "@ai-quotations/shared/pipeline";
import type { LlmConfig } from "@ai-quotations/shared/llm";
import type { Db } from "@ai-quotations/shared/db";
import { decryptCredentials } from "./decrypt-credentials.js";
import type { CaselleRow, PollerDb } from "./mail-poller-db.js";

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
    cartellaDrafts: casella.cartellaDrafts,
    lookbackDays: casella.lookbackDays,
    whitelistMittenti: casella.whitelistMittenti,
  };
}

async function pollCasella(
  pollerDb: PollerDb,
  db: Db,
  casella: CaselleRow,
  attachmentsDir: string,
  llmConfig: LlmConfig,
): Promise<void> {
  const config = buildProviderConfig(casella);
  const provider = new ImapMailProvider(config);

  const summaries = await withRetry(() => provider.listUnread());

  for (const summary of summaries) {
    const full = await withRetry(() => provider.fetchMessage(summary.id));

    const classification = await classifyEmail(llmConfig, {
      subject: full.subject,
      body: full.text ?? full.html,
    });
    if (!QUOTE_CLASSES.includes(classification.class)) {
      // Non genera preventivo, non persistere — ma segna comunque come letta, altrimenti
      // listUnread() la ripresenta (e la riclassifica) ad ogni ciclo successivo.
      await withRetry(() => provider.addLabel(summary.id, "\\Seen"));
      continue;
    }

    const inserted = await pollerDb.insertEmailIfNew({
      casellaId: casella.id,
      messageId: full.messageId,
      mittente: full.from.address,
      oggetto: full.subject,
      corpo: full.text ?? full.html,
      dataRicezione: full.date,
      classificazione: classification.class,
    });

    if (!inserted) {
      // Già processata (dedup per casella+message_id) — marca come letta comunque, nel caso
      // il flag non fosse stato applicato la volta scorsa (es. crash tra insert e addLabel).
      await withRetry(() => provider.addLabel(summary.id, "\\Seen"));
      continue;
    }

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

    // Genera bozza+PDF e li scrive nei Drafts reali (T4.3) — sempre, anche in escalation
    // (righe irrisolte come "da verificare"), mai un invio (regola d'oro 2, solo APPEND).
    await processQuoteEmail(db, llmConfig, provider, attachmentsDir, {
      emailId: inserted.id,
      casellaId: casella.id,
      mittente: full.from.address,
      oggetto: full.subject,
      corpo: full.text ?? full.html,
      classe: classification.class,
      classificationConfidence: classification.confidence,
    });

    await withRetry(() => provider.addLabel(summary.id, "\\Seen"));
  }
}

export async function pollAllCaselle(
  pollerDb: PollerDb,
  db: Db,
  attachmentsDir: string,
  llmConfig: LlmConfig,
): Promise<void> {
  const caselle = await pollerDb.getActiveCaselle();

  for (const casella of caselle) {
    try {
      await pollCasella(pollerDb, db, casella, attachmentsDir, llmConfig);
    } catch (err) {
      console.error(`Casella "${casella.nome}" (id ${casella.id}) fallita, salto:`, err);
    }
  }
}
