# T1.1 — Interfaccia MailProvider + adapter IMAP

Data: 2026-07-22
Task piano: T1.1 (`docs/piano_sviluppo_agente_preventivi_1.md`, Fase 1)
Difficoltà: 2 — Modello dev: Sonnet

## Contesto

Il worker (`apps/worker`) è oggi solo uno stub (health server, nessuna logica di
polling). Questo task introduce il primo pezzo di logica reale: un contratto
`MailProvider` comune a tutti i futuri adapter (IMAP ora, Gmail API in T1.2,
Microsoft Graph in T1.3) e la sua prima implementazione concreta su IMAP.

Lo schema `caselle_email` (T0.2) è già pronto per ospitare la configurazione
per-casella: `provider`, `credenziali_cifrate`, `cartella`, `lookback_days`
(default 2), `whitelist_mittenti` (jsonb). La cifratura reale delle credenziali
e il wiring DB→adapter (decifratura, istanziazione per casella) sono fuori
scope qui: arriveranno quando esiste una dashboard admin per inserire caselle
(Fase 5, RBAC) e/o nel worker di polling multi-casella (T1.4). Le credenziali
fornite dall'utente in questa sessione sono **solo per la verifica live di
questo task**, non un flusso di produzione.

## Architettura

```
packages/shared/src/mail/
  types.ts        — Zod schemas + interfaccia MailProvider
  imap-adapter.ts — ImapMailProvider implements MailProvider (imapflow + mailparser)
  index.ts        — barrel, esposto come subpath "@ai-quotations/shared/mail"
```

Stesso pattern del subpath `@ai-quotations/shared/db` già usato in T0.2: isolato
da `.` per non trascinare dipendenze Node-only (`imapflow`) nel bundle web.

Solo `apps/worker` userà mai `MailProvider` (il dashboard web legge da
`email_ricevute`, non tocca le caselle direttamente) — ma i tipi vivono in
`packages/shared` per coerenza con "unica fonte di verità dei tipi" (CLAUDE.md)
e per essere pronti se in futuro serve validare la stessa forma altrove.

## Contratto MailProvider

```typescript
interface MailProvider {
  listUnread(): Promise<MailMessageSummary[]>;
  fetchMessage(id: string): Promise<MailMessage>;
  fetchAttachments(id: string): Promise<MailAttachment[]>;
  createDraft(input: DraftInput): Promise<{ draftId: string }>;
  addLabel(id: string, label: string): Promise<void>;
}
```

- **`id` nell'interfaccia = UID IMAP** (stringificato), non il Message-ID
  RFC822. Serve per indirizzare `FETCH`/`STORE` nella stessa sessione di
  mailbox — il Message-ID (usato per dedup in T1.4) è un campo separato
  dentro `MailMessageSummary`/`MailMessage`, non l'identificativo usato per le
  operazioni IMAP.
- `listUnread()`: messaggi con flag IMAP `\Seen` falso, già filtrati per
  cartella/lookback_days/whitelist (vedi sotto). Non consulta il DB per "già
  processate" — quel dedup per Message-ID è competenza di T1.4, non di questo
  adapter.
- `fetchMessage(id)`: corpo completo, parsato con `mailparser` nella forma
  `MailMessage` (messageId, from, to, subject, date, text, html, elenco
  allegati come metadati senza contenuto).
- `fetchAttachments(id)`: contenuto binario (`Buffer`) dei singoli allegati.
- `createDraft(input)`: `APPEND` IMAP nella cartella Drafts con flag `\Draft`.
  **Mai un metodo di invio** — coerente con la regola d'oro 2 (l'invio email
  non è mai autonomo, iterazione 2 non implementata).
- `addLabel(id, label)`: `STORE` di un flag/keyword IMAP generico. Non sono le
  label Gmail-specifiche (quelle arrivano con l'adapter Gmail API in T1.2) — su
  IMAP puro è un keyword custom.

`ImapMailProvider` si costruisce con un config **già decifrato**:
```typescript
type ImapProviderConfig = {
  host: string;
  port: number;
  secure: boolean;
  auth: { user: string; pass: string };
  cartella: string;        // default "INBOX"
  lookbackDays: number;     // da caselle_email.lookback_days
  whitelistMittenti: string[]; // da caselle_email.whitelist_mittenti, vuoto = nessun filtro
};
```
La decifratura di `caselle_email.credenziali_cifrate` verso questo config resta
fuori scope (T1.4/T5.x).

## Applicazione filtri (regola d'oro 6 — sempre a livello di fetch)

- **cartella**: apre la mailbox indicata prima di ogni ricerca.
- **lookback_days**: `SINCE` IMAP calcolato da `now - lookbackDays` giorni.
  Nota: `SINCE` ha granularità giorno (limite del protocollo IMAP stesso, non
  un difetto dell'adapter).
- **whitelist mittenti**: `SEARCH` server-side con `{since, seen: false}`, poi
  filtro client-side sul mittente contro la whitelist. Scelta pragmatica: con
  finestra di 2 giorni il volume atteso è basso, non serve una query IMAP per
  ogni indirizzo whitelisted.

## Gestione errori

Le funzioni fanno `throw` su errori di connessione/auth/parsing — nessun
wrapper `Result<T,E>`, coerente con lo stile già usato in `migrate.ts`/`seed.ts`.

## Testing

**Automatico (Vitest, nessuna rete reale, entra in `pnpm -r test:run`):**
Mock di `ImapFlow` (imapflow) per verificare la logica nostra, non il protocollo:
- calcolo corretto della data `SINCE` da `lookbackDays`
- filtro whitelist applicato correttamente
- mapping `mailparser` → `MailMessage`
- `createDraft` chiama `append` con flag `\Draft`
- `addLabel` chiama `messageFlagsAdd` con il keyword

**Verifica live (criterio del piano, manuale, fuori dalla suite automatica):**
Script separato che legge credenziali **solo da env** (mai hardcoded, stesso
pattern di `seed.ts`/`migrate.ts`), si connette a Gmail reale con l'App
Password fornita dall'utente per questa sessione, e prova concretamente:
finestra di lookback rispettata, email fuori finestra ignorate. Eseguito una
tantum durante la chiusura task — non entra in CI (richiederebbe rete +
credenziali su ogni macchina).

## Fuori scope (deliberato)

- Decifratura `credenziali_cifrate` e wiring DB→adapter per casella (T1.4/T5.x)
- Dashboard admin per inserire caselle (Fase 5)
- Dedup per Message-ID (T1.4)
- Adapter Gmail API / Microsoft Graph (T1.2/T1.3)
- Qualsiasi funzione di invio email (mai, regola d'oro 2)
