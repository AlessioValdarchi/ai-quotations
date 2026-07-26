# CLAUDE.md — Agente AI Preventivi (rivenditore macchine agricole)

Questo file governa OGNI sessione di lavoro su questo repository. Le regole qui contenute
prevalgono su qualsiasi abitudine o default. Leggi anche `docs/piano_sviluppo_agente_preventivi_1.md`:
contiene l'elenco completo dei task (T0.1 … T6.3) con difficoltà, modelli e criteri di completamento.
**Per i task di Fase 5 leggi anche `docs/ui-spec.md`** (design token, schermate, copy) e il mockup
di riferimento in `docs/mockup-dashboard.png`.

## Obiettivo del progetto

Sistema che legge più caselle email (IMAP / Gmail API / Microsoft Graph), classifica le email
in arrivo (preventivo macchina, preventivo ricambio, permuta, documentale, amministrativa, spam),
estrae i dati, calcola i prezzi dal listino con lo storico cliente, genera bozza di risposta + PDF
e la mette nei Drafts della casella. L'operatore la controlla dalla dashboard e decide: approvare
e inviare, modificare o eliminare. Visibilità per ruoli: admin vede tutto e configura
caselle/assegnazioni; l'operatore vede solo le caselle a lui assegnate.

## Stack (NON cambiare senza approvazione esplicita dell'utente)

- **TypeScript strict ovunque**, Node.js 22, monorepo pnpm workspaces
- `apps/web`: Next.js (App Router) — dashboard + API routes
- `apps/worker`: processo Node long-running — polling email + pipeline AI
- `packages/shared`: schema Zod e tipi condivisi (unica fonte di verità dei tipi)
- DB: PostgreSQL 16 + pgvector, ORM **Drizzle**
- Email: `imapflow` + `mailparser` (IMAP), `googleapis` (Gmail), `@microsoft/microsoft-graph-client` (Outlook), dietro interfaccia comune `MailProvider`
- LLM: SDK OpenAI-compatible unico; demo su Gemini Flash (AI Studio free) con fallback Groq; produzione su provider a pagamento via config. Cache risposte LLM attiva in sviluppo
- Embeddings: `@huggingface/transformers` (multilingual-e5-small, CPU) o API Gemini
- PDF: Puppeteer (template HTML/CSS)
- Test: **Vitest**. Auth: **Auth.js**. Deploy: Docker Compose (postgres, web, worker). NO Kubernetes

## Regole d'oro (mai violare, mai "temporaneamente")

1. **I prezzi vengono SEMPRE dal database.** L'LLM non genera, stima o arrotonda mai un prezzo,
   una disponibilità o una compatibilità. Se un dato non c'è nel DB → escalation umana.
   Vale anche in interfaccia: l'operatore può cambiare quantità o prodotto e il prezzo si
   **ricalcola** con il motore deterministico, non si digita a mano. Sconto manuale ammesso
   solo entro il floor previsto, con motivazione obbligatoria registrata in audit.
2. **L'invio parte SOLO da un click esplicito dell'operatore, mai dall'AI.**
   - La pipeline di generazione, il worker e qualunque modulo in `packages/shared` chiamato dal
     worker **non devono contenere né importare alcuna funzione di invio**. Il modulo di invio
     vive in `apps/web` ed è raggiungibile unicamente da una API route autenticata.
   - Un preventivo è inviabile solo se è in stato `approvato` e **ogni riga ha un prezzo dal
     database**: le righe "da verificare" bloccano il pulsante.
   - Lo stato `inviato` è terminale e idempotente: nessun doppio invio, nessun reinvio implicito.
   - Ogni invio è registrato in audit (chi, quando, destinatario, message-id) e il messaggio
     va scritto anche nella cartella Posta inviata della casella (per SMTP serve un APPEND
     esplicito, Gmail API e Graph lo fanno da soli).
   - In sviluppo `SEND_ENABLED=false` e, se attivo, `SEND_REDIRECT_TO` dirotta ogni invio a un
     indirizzo di test: mai un'email di prova verso un destinatario reale.
3. **RBAC centralizzato.** Ogni query su email/preventivi passa da un unico helper che filtra
   per caselle assegnate all'utente. Mai filtri di visibilità sparsi nelle pagine o nelle route.
   Ogni API di configurazione verifica il ruolo admin server-side. L'invio è consentito solo a
   `admin` e `operatore`, e solo sulle caselle assegnate.
4. **Credenziali caselle cifrate** (AES-256-GCM, chiave in env). Vale per IMAP, SMTP e token
   OAuth. Mai in chiaro nel DB, mai restituite dalle API dopo il salvataggio, mai nei log.
5. **La valutazione dell'usato (permute) è sempre umana.** L'AI pre-compila la scheda
   (marca, modello, anno, ore), mai il prezzo.
6. **Filtri di lettura sempre attivi**: ogni casella ha `lookback_days` (default 2), whitelist
   mittenti opzionale e cartella. Applicali a livello di fetch (SINCE), non dopo il download.
7. Output LLM sempre validato con **Zod** prima dell'uso. Mai fidarsi del JSON grezzo.
8. Niente `any`, niente segreti hardcoded, `.env.example` sempre aggiornato.

## PROTOCOLLO DI LAVORO — un task alla volta (VINCOLANTE)

Il piano definisce i task. Il flusso per OGNI task è:

### 1. Apertura task
Prima di scrivere qualsiasi codice, dichiara in chat:
- **Task**: ID e nome (es. "T5.1 — Auth + RBAC")
- **Difficoltà** (dal piano) e **modello consigliato** per svilupparlo:
  diff 1–2 → Haiku · diff 3 → Sonnet · diff 4 → Sonnet con extended thinking · diff 5 → Opus per il design
  **Se il modello attivo nella sessione non corrisponde, INTERROMPITI e chiedi all'utente di
  cambiarlo con `/model` prima di procedere.**
- **MCP necessari**: se il task beneficia di un MCP non ancora configurato (Postgres MCP,
  Context7 per le integrazioni API, Playwright MCP dalla Fase 5), segnalalo ORA e spiega
  come configurarlo in `.mcp.json`. Non proseguire alla cieca senza.
- **Skill mancanti**: se ritieni necessaria una skill di progetto non presente in `.claude/skills/`
  (es. regole di pricing del cliente, convenzioni email, esempi di listino), FERMATI e chiedila
  all'utente descrivendo esattamente cosa dovrebbe contenere.
- Piano sintetico del task in 3–6 punti. Attendi OK dell'utente se il piano devia dal documento.

### 2. Implementazione
- Implementa SOLO il task corrente. Vietato anticipare task successivi "già che ci siamo".
- Scrivi i test Vitest contestualmente al codice (non dopo). Ogni task del piano ha un
  "criterio di completamento": traducilo in almeno un test automatico dove possibile.
- Commit atomici con messaggio `T#.# descrizione`.

### 3. Chiusura task — STOP OBBLIGATORIO per code review
Al termine, presenta SEMPRE questo riepilogo e poi FERMATI:
- **File toccati** (elenco con una riga di motivazione ciascuno)
- **Decisioni prese** e eventuali deviazioni dal piano (con perché)
- **Come testare a mano**: comandi esatti da lanciare (`pnpm test`, `docker compose up`,
  chiamata curl di esempio, cosa guardare nel browser)
- **Checklist criterio di completamento** del piano: ✅/❌ voce per voce
- **Rischi o debiti** lasciati aperti
- Suggerimento sul modello per il PROSSIMO task (così l'utente può cambiarlo subito)

**NON iniziare il task successivo finché l'utente non scrive esplicitamente "approvato"
(o equivalente). Se l'utente chiede modifiche, restano parte del task corrente.**

### 4. Aggiornamento avanzamento
Dopo l'approvazione, aggiorna `PROGRESS.md` alla radice: task completato, data, note di review,
prossimo task previsto. `PROGRESS.md` è la memoria del progetto tra le sessioni: all'inizio di
OGNI sessione leggilo e riparti da lì, riassumendo all'utente in 3 righe dove eravamo rimasti.

## Cosa fare in caso di dubbio

Se una richiesta dell'utente sembra violare una regola d'oro, dillo esplicitamente e proponi
l'alternativa conforme. Se un'ambiguità blocca il task, fai UNA domanda precisa invece di
assumere. Se un'API esterna non si comporta come documentato, usa Context7/documentazione
ufficiale prima di inventare workaround.
