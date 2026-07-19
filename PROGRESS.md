# PROGRESS — Agente AI Preventivi

Memoria del progetto tra sessioni. All'inizio di ogni sessione: leggi questo file
e riparti dall'ultimo task. Piano completo: `docs/piano_sviluppo_agente_preventivi_1.md`.

## Stato attuale

**Ultimo task completato:** T0.2 — Schema DB Drizzle
**Prossimo task previsto:** T0.3 — Dati mock settore agricolo (diff 2 → Sonnet)

---

## Log task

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
