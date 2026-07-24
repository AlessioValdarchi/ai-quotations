import { ImapFlow } from "imapflow";
import nodemailer from "nodemailer";

// "Testa connessione" (T5.2): verifica lettura IMAP e invio SMTP con credenziali GIÀ decifrate
// (mai loggate). Non lancia mai: ogni check ritorna {ok,error}. Verifica sia lettura sia invio
// (criterio piano), e fallisce in modo esplicito se mancano i parametri SMTP.
export type TestConnectionInput = {
  provider: "imap" | "gmail" | "microsoft";
  host?: string | null;
  port?: number | null;
  secure?: boolean;
  cartella?: string;
  user: string;
  pass: string;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpSecure?: boolean;
  smtpUser?: string | null;
  smtpPass?: string | null;
};

export type CheckResult = { ok: boolean; error?: string };
export type TestConnectionResult = { read: CheckResult; send: CheckResult };

function errMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

async function checkImapRead(input: TestConnectionInput): Promise<CheckResult> {
  if (!input.host || !input.port) {
    return { ok: false, error: "Host/porta IMAP mancanti" };
  }
  const client = new ImapFlow({
    host: input.host,
    port: input.port,
    secure: input.secure ?? true,
    auth: { user: input.user, pass: input.pass },
    logger: false,
  });
  try {
    await client.connect();
    await client.mailboxOpen(input.cartella ?? "INBOX");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMessage(e) };
  } finally {
    try {
      await client.logout();
    } catch {
      // best effort: connessione già caduta
    }
  }
}

async function checkSmtpSend(input: TestConnectionInput): Promise<CheckResult> {
  if (!input.smtpHost || !input.smtpPort || !input.smtpUser || !input.smtpPass) {
    return { ok: false, error: "Parametri SMTP di invio mancanti" };
  }
  const transporter = nodemailer.createTransport({
    host: input.smtpHost,
    port: input.smtpPort,
    secure: input.smtpSecure ?? true,
    auth: { user: input.smtpUser, pass: input.smtpPass },
  });
  try {
    await transporter.verify();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMessage(e) };
  }
}

export async function testCasellaConnection(
  input: TestConnectionInput,
): Promise<TestConnectionResult> {
  if (input.provider !== "imap") {
    const error = "Provider non ancora supportato per il test (Gmail/Outlook: T1.2/T1.3)";
    return { read: { ok: false, error }, send: { ok: false, error } };
  }
  return {
    read: await checkImapRead(input),
    send: await checkSmtpSend(input),
  };
}
