import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { withRetry, withTimeout } from "@ai-quotations/shared";
import { ImapMailProvider, type MailProviderConfig } from "@ai-quotations/shared/mail";
import { classifyEmail, QUOTE_CLASSES } from "@ai-quotations/shared/classifier";
import { processQuoteEmail } from "@ai-quotations/shared/pipeline";
import type { LlmConfig } from "@ai-quotations/shared/llm";
import type { Db } from "@ai-quotations/shared/db";
import { decryptCredentials } from "./decrypt-credentials.js";
import type { CaselleRow, PollerDb } from "./mail-poller-db.js";

export interface PollOptions {
  // Timeout per singola casella: una casella lenta/bloccata non trattiene l'intero giro.
  casellaTimeoutMs?: number;
  // Cap lunghezza corpo prima delle chiamate LLM: un'email enorme (es. HTML 30KB) mandava
  // il provider LLM in 413 e bloccava la casella (incidente reale T4.3). Chiude il debito T2.2/T4.3.
  maxBodyChars?: number;
}

const DEFAULT_CASELLA_TIMEOUT_MS = 120_000;
const DEFAULT_MAX_BODY_CHARS = 20_000;

function capEmailBody(body: string | undefined, max: number): string | undefined {
  if (body === undefined) return undefined;
  return body.length > max ? body.slice(0, max) + "\n[...corpo troncato]" : body;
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
  maxBodyChars: number,
): Promise<void> {
  const config = buildProviderConfig(casella);
  const provider = new ImapMailProvider(config);

  const summaries = await withRetry(() => provider.listUnread());

  for (const summary of summaries) {
    // Isolamento errore di secondo livello (T5.5): un singolo messaggio malformato non deve
    // fermare l'elaborazione degli altri messaggi della stessa casella.
    try {
      const full = await withRetry(() => provider.fetchMessage(summary.id));
      const corpo = capEmailBody(full.text ?? full.html, maxBodyChars);

      const classification = await classifyEmail(llmConfig, {
        subject: full.subject,
        body: corpo,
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
        corpo,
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
        corpo,
        classe: classification.class,
        classificationConfidence: classification.confidence,
      });

      await withRetry(() => provider.addLabel(summary.id, "\\Seen"));
    } catch (err) {
      console.error(
        `Messaggio ${summary.id} (casella "${casella.nome}" id ${casella.id}) fallito, salto:`,
        err,
      );
      // Poison message: marcalo \Seen così non viene riprocessato (e riclassificato con una nuova
      // chiamata LLM) ad ogni giro. best-effort — se anche addLabel fallisce non blocca il resto.
      // ponytail: marca \Seen su qualunque errore per garantire avanzamento; distinguere transiente
      // vs poison se dovessimo perdere email legittime.
      try {
        await provider.addLabel(summary.id, "\\Seen");
      } catch (markErr) {
        console.error(`Impossibile marcare \\Seen il messaggio ${summary.id}:`, markErr);
      }
    }
  }
}

export async function pollAllCaselle(
  pollerDb: PollerDb,
  db: Db,
  attachmentsDir: string,
  llmConfig: LlmConfig,
  options: PollOptions = {},
): Promise<void> {
  const casellaTimeoutMs = options.casellaTimeoutMs ?? DEFAULT_CASELLA_TIMEOUT_MS;
  const maxBodyChars = options.maxBodyChars ?? DEFAULT_MAX_BODY_CHARS;
  const caselle = await pollerDb.getActiveCaselle();

  for (const casella of caselle) {
    // Isolamento errore di primo livello (T1.4/T5.5): una casella in errore o troppo lenta
    // non ferma le altre. Esito registrato per il badge Attiva/Sospesa/Errore del pannello admin.
    try {
      await withTimeout(
        pollCasella(pollerDb, db, casella, attachmentsDir, llmConfig, maxBodyChars),
        casellaTimeoutMs,
        `casella "${casella.nome}" (id ${casella.id})`,
      );
      await pollerDb.recordPollResult(casella.id, null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`Casella "${casella.nome}" (id ${casella.id}) fallita, salto:`, err);
      await pollerDb.recordPollResult(casella.id, msg);
    }
  }
}
