# AI Quotations — Agent-driven quote management system

System che legge più caselle email, classifica le richieste, estrae i dati, calcola i prezzi dal listino, genera bozze di risposta + PDF e le propone all'operatore via dashboard.

## Setup locale (sviluppo)

1. Dalla cartella `ai-quotations`, quella che contiene `docker-compose.yml`, crea `.env` se manca. In PowerShell:

   ```powershell
   if (!(Test-Path .env)) { Copy-Item .env.example .env }
   ```

   Imposta `AUTH_SECRET` e `CREDENTIALS_ENCRYPTION_KEY` in `.env` con due valori distinti generati da 32 byte casuali in Base64. Puoi usare `openssl rand -base64 32` una volta per ogni valore. Per provare la dashboard senza chiavi LLM, mantieni `POLLING_ENABLED=false`. Per abilitare le scansioni, configura il provider LLM principale e la sua chiave.

2. Avvia lo stack Docker. Le immagini installano le dipendenze del progetto durante la build.

   ```powershell
   docker compose up -d --build --wait
   docker compose exec web pnpm --filter @ai-quotations/shared db:migrate
   ```

### Caricare il listino di test

Per caricare i dati demo per la prima volta nel PostgreSQL di Docker Compose, esegui questi comandi da `ai-quotations` dopo aver avviato i container e applicato le migrazioni. I dati sono salvati nel volume `postgres_data` e persistono se riavvii o ricrei il container.

```powershell
docker compose exec web pnpm --filter @ai-quotations/shared db:seed
docker compose exec worker pnpm --filter @ai-quotations/shared db:embed-catalog
```

`db:seed` carica i 110 prodotti demo (30 macchine e 80 ricambi), le compatibilità, i clienti e gli account demo. Se la tabella `clienti` contiene già record, lo script salta il caricamento.

`db:embed-catalog` indicizza i prodotti privi di indice e abilita la ricerca per marca, modello e descrizione. Ripeti il comando quando aggiungi prodotti.

Apri la [dashboard](http://localhost:3000) e accedi con `admin@rivenditore-test.it` e password `admin-demo`. Lo stato del web è disponibile su [`/api/health`](http://localhost:3000/api/health). Per verificare anche il worker dalla rete Docker, usa `docker compose ps`.

Per eseguire i test in locale, installa le dipendenze con `pnpm install` ed esegui `pnpm -r test`.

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
