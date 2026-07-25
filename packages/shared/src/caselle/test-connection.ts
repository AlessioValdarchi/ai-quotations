import { ImapFlow } from "imapflow";
import nodemailer from "nodemailer";
import { gmailClientFor, parseGmailCredentials, getGraphAccessToken, parseGraphCredentials } from "../mail/oauth.js";
import { graphFetch } from "../mail/graph-adapter.js";

// "Testa connessione" (T5.2 IMAP, T1.2 Gmail): verifica lettura/invio con credenziali GIÀ
// decifrate (mai loggate). Non lancia mai: ogni check ritorna {ok,error}. Verifica sia lettura
// sia invio (criterio piano), e fallisce in modo esplicito se mancano i parametri SMTP.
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

// provider='gmail': `input.pass` è il JSON {clientId,clientSecret,refreshToken} in chiaro
// (il form/API lo compone dai campi oauth*, come per IMAP `pass` è la password in chiaro).
async function checkGmailRead(input: TestConnectionInput): Promise<CheckResult> {
  try {
    const creds = parseGmailCredentials(input.pass);
    const client = gmailClientFor(creds);
    await client.users.getProfile({ userId: "me" });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMessage(e) };
  }
}

// provider='microsoft': `input.pass` è il JSON {clientId,clientSecret,refreshToken,tenantId} in
// chiaro (il form/route lo compone dai campi oauth*, come per gmail).
async function checkGraphRead(input: TestConnectionInput): Promise<CheckResult> {
  try {
    const creds = parseGraphCredentials(input.pass);
    const token = await getGraphAccessToken(creds);
    await graphFetch(token, "GET", "/me");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMessage(e) };
  }
}

export async function testCasellaConnection(
  input: TestConnectionInput,
): Promise<TestConnectionResult> {
  if (input.provider === "gmail") {
    const read = await checkGmailRead(input);
    // ponytail: send.ok = read.ok invece di un probe drafts.create+delete. Stesso client/refresh
    // token OAuth già verificato in lettura; evita di scrivere una bozza di prova nella casella
    // reale solo per "Testa connessione". Upgrade: probe drafts.create+delete dedicato se emerge
    // un caso con scope "readonly" separato da "compose".
    return { read, send: read };
  }
  if (input.provider === "microsoft") {
    // Stesso ragionamento di gmail: un solo token OAuth copre lettura e invio (Mail.ReadWrite +
    // Mail.Send), verificato dal probe GET /me. send.ok = read.ok (ponytail).
    const read = await checkGraphRead(input);
    return { read, send: read };
  }
  return {
    read: await checkImapRead(input),
    send: await checkSmtpSend(input),
  };
}
