# PROGRESS — Agente AI Preventivi

Memoria del progetto tra sessioni. All'inizio di ogni sessione: leggi questo file
e riparti dall'ultimo task. Piano completo: `docs/piano_sviluppo_agente_preventivi_1.md`.

## Stato attuale

**Ultimo task completato:** T1.1 — Interfaccia MailProvider + adapter IMAP
**Prossimo task previsto:** T1.4 — Worker di polling multi-casella (diff 3 → Sonnet).
T1.2/T1.3 (Gmail API / Microsoft Graph) rimandati dopo la Fase 4, come già previsto dal piano
("con T1.1 (IMAP) copri Gmail e quasi tutti i provider per la demo").

---

## Log task

### ✅ T1.1 — Interfaccia MailProvider + adapter IMAP — 2026-07-22
`packages/shared/src/mail/`: `types.ts` (Zod schemas + interfaccia `MailProvider`),
`imap-adapter.ts` (`ImapMailProvider`, tutti i 5 metodi: listUnread, fetchMessage,
fetchAttachments, createDraft, addLabel), `index.ts` (barrel, subpath
`@ai-quotations/shared/mail`, isolato da `.` root per non trascinare `imapflow`/`mailparser`
nel bundle web), `verify-live.ts` (script di verifica manuale, credenziali solo da env).
Eseguito con `superpowers:subagent-driven-development` in un worktree isolato (6 task,
implementer + reviewer per task, review finale whole-branch), poi merge fast-forward su `master`.

**Criterio piano:** legge la casella reale rispettando la finestra di 2 giorni, email fuori
finestra ignorate → ✅ **verificato dal vivo** su `valdanito994@gmail.com` (Gmail, App Password):
15 email reali trovate, tutte datate 2026-07-20/22 (finestra corretta da oggi 22/07). Filtri
(cartella/lookback_days/whitelist) applicati sempre a livello di fetch (regola d'oro 6), mai dopo.
Test Vitest: 34 nuovi sul modulo mail (mock di `ImapFlow`/`mailparser`, nessuna rete reale).
Totale monorepo 37/37.

**Decisioni prese:**
- `id` = UID IMAP stringificato, `messageId` separato (RFC822) — mai confusi, servono a scopi diversi.
- `ImapMailProvider` prende un config **già decifrato** — decifratura reale di
  `caselle_email.credenziali_cifrate` resta fuori scope (arriva quando esiste una dashboard
  admin per inserire caselle, T1.4/T5.x). Le credenziali Gmail fornite in questa sessione sono
  **solo per la verifica live di questo task**, non un flusso di produzione.
- `createDraft` usa `withConnection` (niente lock mailbox, `append` lavora su path a sé);
  `addLabel`/`fetchMessage`/`fetchAttachments`/`listUnread` usano `withMailbox`.
- `createDraft` non invia mai (regola d'oro 2) — solo `APPEND` IMAP con flag `\Draft`.

**Incidente di processo (risolto, nessuna perdita dati):** un subagent implementer ha committato
Task 1 su `master` invece che sul worktree isolato (il prompt diceva "lavora da: <path>" solo in
prosa, non bastava). Corretto spostando il commit sul branch giusto e riportando `master`
indietro; da Task 2 in poi aggiunto un guardrail esplicito nel prompt (verifica
`git branch --show-current` prima di ogni commit) — non si è più ripetuto.

**Debiti aperti (tracciati per quando `createDraft` viene davvero collegato, T1.4+):**
- `createDraft` non gestisce charset UTF-8/MIME né codifica RFC2047 del subject — testo italiano
  accentato (à/è/ì/ò/ù) si corromperebbe nella bozza salvata. Latente: nessuno chiama ancora
  `createDraft`. Da risolvere prima di usarlo con contenuto reale.
- Cartella "Drafts" hardcoded in `createDraft` — Gmail usa `[Gmail]/Drafts`, altri server variano.
  Da rendere configurabile/SPECIAL-USE quando `createDraft` viene wired.
- Whitelist mittenti a substring-match (non domain-exact) — scelta deliberata di semplicità dal
  piano, non un bug.
- `listUnread` scarta silenziosamente un messaggio senza `envelope.from.address` (nessun log);
  `fetchMessage` invece restituisce `from: {address: ""}` per lo stesso caso — asimmetria minore
  tra i due path di lettura.
- Output mailparser non ripassato attraverso gli schemi Zod di `types.ts` al ritorno di
  `fetchMessage` — varrebbe la pena validare il confine di fiducia esterno (IMAP/mailparser)
  con `MailMessageSchema.parse(...)`, coerente con la disciplina "schema-first" del progetto.

---

### ✅ T0.3 — Dati mock settore agricolo — 2026-07-22
Seed idempotente in `packages/shared/src/db/seed.ts` (logica DB) +
`packages/shared/src/db/seed-data.ts` (dati puri, importabili senza aprire connessioni).
30 macchine (trattori/motoseghe/decespugliatori/rasaerba), 80 ricambi (catene, barre, candele,
filtri aria/olio/gasolio, lame, testine, cinghie, batterie, kit taglienti), 113 righe di
matrice compatibilità, 10 clienti, 20 righe storico preventivi, 2 utenti demo (1 admin,
1 operatore), 3 caselle email.

**Criterio piano:** seed idempotente, query di verifica passano → ✅ (doppia esecuzione reale,
seconda fa skip; verificato via Postgres MCP: conteggi corretti, join compatibilità funzionante,
operatore assegnato solo a "Preventivi Macchine", admin senza assegnazioni esplicite).
Test Vitest: 8 nuovi (statici, su `seed-data.ts`, nessuna dipendenza da DB live). Totale 18/18.

**Deviazione dal piano (documentata nel piano stesso):** le "12+ email di test etichettate"
NON sono state fabbricate in questo seed — la nota del piano dice esplicitamente che i testi
li prepara l'utente più avanti, da inviare alla casella di test da account diversi.
`email_ricevute`/`preventivi_generati`/`permute` restano vuote, si popolano quando arrivano
email reali (Fase 1/2).

**Decisioni prese:**
- Dati (`seed-data.ts`) separati dallo script DB (`seed.ts`) — necessario per evitare che un test
  che importa i dati apra per sbaglio una connessione Postgres reale a import-time.
- Idempotenza via guard singolo a inizio script (se `clienti` non vuota, skip tutto) invece di
  `ON CONFLICT` sparso su ogni tabella — più semplice per uno script di seed demo.
- Credenziali caselle: placeholder esplicito `SEED_PLACEHOLDER_NON_CIFRATO`, non un segreto reale.

**Debiti aperti:** corpus email di test da fare quando arrivano i testi reali (non bloccante fino
a T1.x/T2.x). Nessun comando di "reset pulito" del seed — richiede `docker compose down -v` manuale.

---

### ✅ T0.2 — Schema DB con Drizzle — 2026-07-19
10 tabelle in `packages/shared/src/db/schema.ts`: business (`prodotti`, `compatibilita`,
`clienti`, `storico_preventivi`, `email_ricevute`, `preventivi_generati`, `permute`) + RBAC
(`utenti`, `caselle_email`, `assegnazioni_caselle`). Driver `node-postgres`, migrazione
generata e applicata al container postgres via `drizzle-kit`.

**Criterio piano:** migrazioni applicate, FK e vincoli verificati via Postgres MCP → ✅
(10/10 tabelle in `information_schema`, tutte le FK/unique presenti, `lookback_days` default 2
confermato). MCP postgres è **read-only per design**: un INSERT di test per una FK violation
è stato bloccato dall'MCP stesso — verifica fatta via query strutturali su `information_schema`.
Test Vitest: 6 nuovi (regressione sull'SQL di migrazione generato) + fix di un bug latente T0.1
(`index.test.ts` import senza `.js`, mai emerso prima per un falso positivo `@types/react` che
bloccava il typecheck). Totale 10/10 test.

**Setup MCP (richiesto da questo task):** `.mcp.json` con server `postgres`
(`@modelcontextprotocol/server-postgres`) e `context7` (`@upstash/context7-mcp`). Approvazione
bloccata da un bug di frammentazione case-sensitive dei path progetto in `~/.claude.json`
(`c:/...` vs `C:\...` sono voci diverse per Claude Code) — risolto chiudendo e riaprendo la
finestra VSCode sulla cartella.

**Decisioni prese:**
- Driver `node-postgres` (non `postgres-js`) — pattern migrator più documentato.
- Colonne identity (`generatedAlwaysAsIdentity()`) invece di `serial`.
- `credenziali_cifrate` è già colonna `text` pronta per ciphertext — cifratura reale (AES-256-GCM)
  implementata quando arriva la logica di salvataggio casella (T1.x/T5.x), non ora.
- `whitelist_mittenti` come `jsonb` (non `text[]`) — tipizzato con `.$type<string[]>()`.
- Export `@ai-quotations/shared/db` separato da `.` — evita di trascinare `pg` nel bundle web.

**Debiti aperti:** nessun seed dati (T0.3). Cifratura credenziali non implementata (solo colonna
pronta). `storico_preventivi` granulare per riga-prodotto, non per preventivo intero — da
rivalutare se T3.3 richiede raggruppamento per preventivo.

---

### ✅ T0.1 — Monorepo (pnpm) + Docker Compose — 2026-07-19
Monorepo pnpm workspaces: `apps/web` (Next.js 15), `apps/worker` (Node, health server),
`packages/shared` (Zod). Docker Compose: postgres (pgvector:pg16), web, worker. `.env.example`.

**Criterio piano:** `docker compose up` parte, web e worker healthy → ✅ **verificato coi container reali**
(web `/api/health` → 200 `{"status":"ok"}`, worker `/health` → `{"status":"ok"}`, 3/3 healthy).
Test Vitest 4/4.

**Note review (bug trovati e corretti sullo scaffold iniziale):**
- worker usava `Bun.serve` (allucinato, stack è Node) → riscritto con `http` di Node
- import NodeNext senza `.js`, healthcheck con `curl` assente in alpine → `wget`
- web Dockerfile aspettava output standalone non configurato → single-stage + `next start`
- Dockerfile single-stage `COPY . .` (frozen-lockfile con tutti i manifest); worker via `tsx`
- `postcss` pinnato 8.4.31 (dedup + policy supply-chain), `onlyBuiltDependencies: [esbuild, sharp]`,
  pnpm pinnato `@10.27.0` nei Dockerfile per build riproducibile

**Debiti aperti:** immagini Docker single-stage (grandi, con devDeps) — multi-stage se conta la size
(commento `ponytail:` nei Dockerfile). Worker gira via `tsx` senza compile.

---

## Come ripartire
- `pnpm install` → `pnpm -r test:run` (4 test)
- `docker compose up --build` → web su :3000, worker healthcheck interno :3001
- Stop: `docker compose down` (`-v` per azzerare il volume postgres)
