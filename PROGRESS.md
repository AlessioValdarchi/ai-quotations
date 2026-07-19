# PROGRESS — Agente AI Preventivi

Memoria del progetto tra sessioni. All'inizio di ogni sessione: leggi questo file
e riparti dall'ultimo task. Piano completo: `docs/piano_sviluppo_agente_preventivi_1.md`.

## Stato attuale

**Ultimo task completato:** T0.1 — Monorepo + Docker Compose
**Prossimo task previsto:** T0.2 — Schema DB Drizzle (diff 3 → Sonnet)

---

## Log task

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
