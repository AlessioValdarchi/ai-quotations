# AI Quotations — Agent-driven quote management system

System che legge più caselle email, classifica le richieste, estrae i dati, calcola i prezzi dal listino, genera bozze di risposta + PDF e le propone all'operatore via dashboard.

## Setup locale (sviluppo)

1. Copia `.env.example` in `.env` e adatta se necessario:
   ```bash
   cp .env.example .env
   ```

2. Installa dipendenze:
   ```bash
   pnpm install
   ```

3. (Opzionale) Esegui test:
   ```bash
   pnpm -r test
   ```

4. Avvia via Docker Compose:
   ```bash
   docker compose up --build
   ```

   Attendi che tutti i servizi risultino `healthy`:
   - `postgres`: database ready
   - `web`: Next.js app listening on 3000
   - `worker`: polling service listening on 3001

5. Verifica health:
   ```bash
   # In un altro terminale
   curl http://localhost:3000/api/health
   curl http://localhost:3001/health
   ```

6. Accedi alla dashboard:
   - URL: http://localhost:3000
   - (Autenticazione: implementata in Fase 5)

## Stack

- **Frontend**: Next.js 15 (App Router) — `apps/web`
- **Worker**: Node.js long-running process — `apps/worker`
- **Shared**: Zod schema e tipi condivisi — `packages/shared`
- **Database**: PostgreSQL 16 + pgvector
- **Test**: Vitest
- **Orchestrazione**: Docker Compose

## Struttura monorepo (pnpm workspaces)

```
apps/
  └─ web/    Next.js dashboard + API routes
  └─ worker/ Polling email + pipeline AI
packages/
  └─ shared/ Schema Zod, tipi, funzioni condivise
```

## Arresto

```bash
docker compose down
```

Per rimuovere anche i dati:
```bash
docker compose down -v
```

## Documentazione del progetto

- `CLAUDE.md` — regole d'oro e protocollo di lavoro
- `docs/piano_sviluppo_agente_preventivi_1.md` — roadmap dettagliata (T0.1 … T6.3)
- `PROGRESS.md` — stato avanzamento tra sessioni (creato dopo T0.1)

## Contatti

Tech lead: email nel CLAUDE.md
