import { ImapMailProvider } from "./imap-adapter.js";
import { GmailMailProvider } from "./gmail-adapter.js";
import { GraphMailProvider } from "./graph-adapter.js";
import { parseGmailCredentials, parseGraphCredentials } from "./oauth.js";
import { decryptCredential } from "../crypto/index.js";
import type { MailProvider } from "./types.js";

// Riga casella minimale che serve alla factory (sottoinsieme di caselleEmail).
export interface CasellaProviderRow {
  provider: "imap" | "gmail" | "microsoft";
  indirizzo: string;
  host: string | null;
  port: number | null;
  secure: boolean;
  credenzialiCifrate: string;
  cartella: string;
  cartellaDrafts: string;
  lookbackDays: number;
  whitelistMittenti: string[];
}

export function createMailProvider(casella: CasellaProviderRow): MailProvider {
  const opts = {
    cartella: casella.cartella,
    cartellaDrafts: casella.cartellaDrafts,
    lookbackDays: casella.lookbackDays,
    whitelistMittenti: casella.whitelistMittenti,
  };
  switch (casella.provider) {
    case "imap": {
      if (!casella.host || !casella.port) {
        throw new Error(`Casella IMAP senza host/port: ${casella.indirizzo}`);
      }
      return new ImapMailProvider({
        host: casella.host,
        port: casella.port,
        secure: casella.secure,
        auth: { user: casella.indirizzo, pass: decryptCredential(casella.credenzialiCifrate) },
        cartella: casella.cartella,
        cartellaDrafts: casella.cartellaDrafts,
        lookbackDays: casella.lookbackDays,
        whitelistMittenti: casella.whitelistMittenti,
      });
    }
    case "gmail":
      return new GmailMailProvider(parseGmailCredentials(decryptCredential(casella.credenzialiCifrate)), opts);
    case "microsoft":
      return new GraphMailProvider(parseGraphCredentials(decryptCredential(casella.credenzialiCifrate)), opts);
    default: {
      const _exhaustive: never = casella.provider;
      throw new Error(`Provider non supportato: ${String(_exhaustive)}`);
    }
  }
}
