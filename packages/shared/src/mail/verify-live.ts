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
