# PROGRESS — Agente AI Preventivi

Memoria del progetto tra sessioni. All'inizio di ogni sessione: leggi questo file
e riparti dall'ultimo task. Piano completo: `docs/piano_sviluppo_agente_preventivi_1.md`.

## Stato attuale

**Ultimo task completato:** T0.3 — Dati mock settore agricolo
**Prossimo task previsto:** T1.1 — Interfaccia MailProvider + adapter IMAP (diff 2 → Sonnet)

---

## Log task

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
