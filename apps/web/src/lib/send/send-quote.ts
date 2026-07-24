import type { SessionUser } from "../rbac";
import { assertCasellaVisibile } from "../dashboard-data";
import type { MailSender } from "./types";
import type { ComposedQuoteEmail } from "../compose-quote-email";

// Contesto minimo per decidere l'invio, letto dal DB.
export interface SendContext {
  preventivoId: number;
  stato: string;
  casellaId: number;
  from: string; // indirizzo mittente della casella
  righeDaVerificare: boolean;
}

// Confine DB dell'invio (come PollerDb nel worker): rende la macchina a stati testabile senza
// DB/SMTP reali. L'implementazione drizzle è in create-send-db.ts, verificata dal vivo.
export interface SendDb {
  load(preventivoId: number): Promise<SendContext | undefined>;
  countRecentSends(userId: number, since: Date): Promise<number>;
  // UPDATE condizionale approvato→inviato: true se questa chiamata ha "agganciato" l'invio
  // (idempotenza: un secondo tentativo trova stato != approvato e ottiene false).
  claim(preventivoId: number): Promise<boolean>;
  finalize(preventivoId: number, messageId: string): Promise<void>;
  revert(preventivoId: number): Promise<void>;
  audit(preventivoId: number, userId: number, azione: string, dettaglio?: string): Promise<void>;
}

export interface InviaDeps {
  sendDb: SendDb;
  visibleCasellaIds: number[] | null; // null = admin (tutte)
  compose: () => Promise<ComposedQuoteEmail>;
  // Costruisce il transport dalla casella (decifra le credenziali). Fallisce in modo esplicito se
  // i parametri SMTP mancano: viene invocato PRIMA del claim, così una casella mal configurata
  // non flippa mai lo stato del preventivo.
  makeSender: () => Promise<MailSender>;
  sendEnabled: boolean;
  redirectTo?: string;
  rateLimitPerMin: number;
}

export type SendResult =
  | { status: "inviato"; messageId: string }
  | { status: "gia_inviato" }
  | { status: "disabilitato" };

// Invia un preventivo approvato. Unica azione irreversibile del sistema: idempotente e terminale.
// L'ordine dei controlli è deliberato — nessuno stato viene toccato finché ogni precondizione
// (visibilità, stato, righe prezzate, rate limit, SEND_ENABLED) non è soddisfatta.
export async function inviaPreventivo(
  user: SessionUser,
  preventivoId: number,
  deps: InviaDeps,
): Promise<SendResult> {
  const { sendDb } = deps;

  const ctx = await sendDb.load(preventivoId);
  if (!ctx) throw new Error("Preventivo inesistente");

  // RBAC: solo caselle visibili all'utente (fail closed).
  assertCasellaVisibile(deps.visibleCasellaIds, ctx.casellaId);

  // Stato terminale idempotente: se è già inviato, non si reinvia.
  if (ctx.stato === "inviato") return { status: "gia_inviato" };
  if (ctx.stato !== "approvato") {
    throw new Error("Solo un preventivo approvato può essere inviato");
  }
  // Regola d'oro 2: nessuna riga "da verificare" (ri-controllo al momento dell'invio).
  if (ctx.righeDaVerificare) {
    throw new Error("Preventivo con righe da verificare: non inviabile");
  }

  // Rate limit per utente (durevole, da audit_log): finestra di 1 minuto.
  const since = new Date(Date.now() - 60_000);
  const recent = await sendDb.countRecentSends(user.id, since);
  if (recent >= deps.rateLimitPerMin) {
    throw new Error("Troppi invii in poco tempo: attendi un minuto");
  }

  // Sicurezza in sviluppo: con SEND_ENABLED=false nulla parte e lo stato resta approvato.
  if (!deps.sendEnabled) return { status: "disabilitato" };

  // Transport costruito e validato PRIMA del claim: se la casella non ha i parametri SMTP,
  // fallisce qui senza toccare lo stato del preventivo.
  const sender = await deps.makeSender();

  // Claim idempotente: solo una chiamata aggancia approvato→inviato. Race/doppio click → false.
  const claimed = await sendDb.claim(preventivoId);
  if (!claimed) return { status: "gia_inviato" };

  try {
    const composed = await deps.compose();
    const to = deps.redirectTo ?? composed.to; // redirect a indirizzo di test in sviluppo
    const { messageId } = await sender.send({
      from: ctx.from,
      to,
      subject: composed.subject,
      text: composed.text,
      attachments: [
        { filename: composed.pdfFilename, content: composed.pdfBuffer, contentType: "application/pdf" },
      ],
    });
    await sendDb.finalize(preventivoId, messageId);
    await sendDb.audit(preventivoId, user.id, "inviato", `destinatario=${to} message-id=${messageId}`);
    return { status: "inviato", messageId };
  } catch (err) {
    // L'invio non è andato a buon fine: si ripristina lo stato inviabile e si traccia il fallimento.
    await sendDb.revert(preventivoId);
    await sendDb.audit(preventivoId, user.id, "invio_fallito", err instanceof Error ? err.message : String(err));
    throw err;
  }
}
