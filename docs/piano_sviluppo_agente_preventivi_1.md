# Piano di sviluppo — Agente AI Preventivi per rivenditore macchine agricole
### v3.1 — aggiornato al 23/07/2026: Fasi 0–4 completate, invio dalla dashboard (T5.6), polling configurabile in Fase 5

**Progetto:** sistema che legge più caselle email (Gmail, Outlook, IMAP generico), riconosce le richieste di preventivo (macchine nuove, ricambi/accessori, permute usato), scarica gli allegati, genera una bozza di risposta con prezzi da listino e storico cliente, e la propone all'operatore che può approvarla, modificarla o eliminarla. Visibilità delle caselle regolata da ruoli: l'admin vede tutto, ogni operatore vede solo le caselle a lui assegnate.

> **Stato:** Fasi 0–4 ✅ completate (vedi `PROGRESS.md` per il log dettagliato di ogni task).
> Demo minima raggiunta: email reale → classificazione → matching → prezzo dal DB → bozza + PDF nei Drafts.
> **Prossimo task: T5.1.** Rimandati fuori percorso critico: T1.2, T1.3, T2.4, T2.5, T3.5.

**Decisioni architetturali (v3)**

| Componente | Scelta | Motivazione |
|---|---|---|
| Linguaggio | **TypeScript ovunque** (Node.js 22) | Competenza del developer > ecosistema teorico; tipi condivisi FE/BE |
| App web | **Next.js** (App Router): dashboard + API routes | Un solo framework per UI e API |
| Worker | **Processo Node separato** nello stesso monorepo: polling email + pipeline AI | I processi long-running non vivono dentro Next.js; 2 container in Compose |
| ORM | Drizzle + PostgreSQL 16 + pgvector | Leggero, type-safe, supporto pgvector |
| Validazione | Zod (schema condivisi FE/BE/LLM output) | Un'unica fonte di verità per i tipi |
| Auth & RBAC | Auth.js (NextAuth), ruoli admin/operatore, assegnazione caselle per utente | Filtro visibilità centralizzato a livello query |
| Email | Interfaccia `MailProvider`: imapflow (IMAP), googleapis (Gmail), microsoft-graph-client (Outlook) | Multi-provider richiesto |
| Filtri lettura | **`lookback_days` (default 2)** + whitelist mittenti + cartella/label, configurabili per casella | Privacy sulla casella personale in test |
| **Frequenza polling** | **Un unico job globale ogni 5 minuti** (`POLLING_INTERVAL_MINUTES`), che a ogni giro cicla tutte le caselle attive. Nessun intervallo per singola casella. In sviluppo disattivato (`POLLING_ENABLED=false`) + trigger manuale | Un solo scheduler e un solo lock: comportamento prevedibile e banale da diagnosticare. La frequenza NON incide sui costi LLM (le chiamate scattano solo su email nuove) |
| Permessi email | Lettura + creazione bozze + **invio su click esplicito dell'operatore dalla dashboard** (scope `send` per Gmail/Graph, credenziali SMTP per IMAP). Nessuna funzione di invio nel worker o nella pipeline AI | L'AI non invia mai da sola; l'operatore sì, con un click |
| **Stato di invio** | **Il database è l'unica fonte di verità** (`preventivi_generati.stato`): `bozza → approvato → inviato`. Il sistema non interroga mai la casella per sapere se un preventivo è partito | Comportamento prevedibile, nessuna dipendenza dallo stato remoto della posta |
| **Credenziali di invio** | Lette dal DB per ciascuna casella (configurate dall'admin in T5.2, cifrate): SMTP per IMAP, token OAuth per Gmail/Graph | L'invio non richiede interazione con il provider oltre alla consegna |
| LLM demo | Gemini Flash via AI Studio (free) + Groq fallback, tramite SDK OpenAI-compatible | Gratuito, multimodale, 1.500 req/giorno |
| LLM produzione | API a pagamento no-training (Anthropic/OpenAI) | Mai dati reali su free tier |
| Embeddings | transformers.js (multilingual-e5-small, CPU) oppure API embeddings Gemini | Zero Python, zero costi |
| PDF | Puppeteer (HTML → PDF) | Template in HTML/CSS, già in ecosistema Node |
| Test | Vitest + test set email etichettato come regressione | La rete di sicurezza del progetto |
| Orchestrazione | Docker Compose (NO Kubernetes): postgres, web, worker | Gira nei 2 GB locali |
| Dati | Mock realistici settore agricolo (T0.3) | Listini reali non ancora disponibili |

---

## Legenda difficoltà e scelta modelli

**Difficoltà del task (1–5)** → quale modello usare **in Claude Code per sviluppare** quel task:

| Diff. | Significato | Modello Claude Code consigliato |
|---|---|---|
| 1 | Boilerplate, config, script ripetitivi | Haiku 4.5 |
| 2 | Codice standard con logica semplice | Haiku 4.5 o Sonnet 4.6 |
| 3 | Logica di business, integrazioni API, prompt engineering | Sonnet 4.6 |
| 4 | Logica complessa con molti casi limite | Sonnet 4.6 (extended thinking) |
| 5 | Cuore architetturale del sistema | Opus 4.8 per progettare, Sonnet 4.6 per implementare |

**Modello runtime** = LLM che eseguirà la funzione quando il software gira (solo nei task con AI a runtime). In demo free tier; tra parentesi l'equivalente produzione.

> In Claude Code cambi modello con `/model`. Strategia: Sonnet come default, Haiku per i task 1–2, Opus solo per i task di design. Docs: https://docs.claude.com/en/docs/claude-code/overview

---

## Setup Claude Code (✅ già completato in Fase 0)

1. **`CLAUDE.md` alla radice del monorepo** con stack, protocollo di lavoro task-by-task e regole d'oro: *"i prezzi vengono SEMPRE dal database, mai generati dall'LLM"*, *"l'invio email non è MAI autonomo: nessuna funzione di invio nella pipeline né scope OAuth per farlo — 'Approva e invia' è iterazione 2"*, *"ogni query sulle email passa dal filtro RBAC centralizzato"*.
2. **MCP server in `.mcp.json`:** Postgres MCP (read-only per design) e Context7 ✅ configurati in T0.2. **Playwright MCP: da configurare in Fase 5** per testare la dashboard nel browser. GitHub MCP opzionale.
3. **Skill custom** in `.claude/skills/`: `pricing-rules`, `email-parsing`.
4. **Plugin marketplace** (https://plugins.claude.ai): plugin di workflow TDD — i test di regressione sono la rete di sicurezza del progetto.

---

## FASE 0 — Fondamenta ✅ COMPLETATA

| ID | Task | Diff. | Stato |
|---|---|---|---|
| T0.1 | Monorepo pnpm (`apps/web`, `apps/worker`, `packages/shared`) + Docker Compose | 1 | ✅ 19/07 |
| T0.2 | Schema DB Drizzle: 10 tabelle business + RBAC, migrazioni applicate | 3 | ✅ 19/07 |
| T0.3 | Dati mock settore agricolo: 30 macchine, 80 ricambi, 113 righe compatibilità, 10 clienti, 20 preventivi storici, 2 utenti demo, 3 caselle | 2 | ✅ 22/07 |

---

## FASE 1 — Ingestione email multi-casella (parzialmente completata)

| ID | Task | Diff. | Modello dev | Strumenti | Criterio di completamento | Stato |
|---|---|---|---|---|---|---|
| T1.1 | Interfaccia `MailProvider` + adapter **IMAP** (imapflow + mailparser), filtri per casella applicati a livello di fetch | 2 | Sonnet | Context7 (imapflow) | Legge la casella reale rispettando la finestra temporale | ✅ |
| T1.4 | Worker di polling **multi-casella**: deduplica per Message-ID, retry/riconnessione, allegati su volume condiviso | 3 | Sonnet | Postgres MCP | 2+ caselle in parallelo, 24h senza duplicati né crash | ✅ |
| T1.2 | Adapter **Gmail API** (googleapis), OAuth2, scope minimi `gmail.readonly` + `gmail.compose` | 3 | Sonnet | Context7 (googleapis) | Stessa suite di test di T1.1 passa su Gmail API | ⏸ rimandato |
| T1.3 | Adapter **Microsoft Graph** (Outlook/M365), app Azure, device code flow | 3 | Sonnet | Context7 (msgraph) | Stessa suite passa su Outlook | ⏸ rimandato |

---

## FASE 2 — Cervello: classificazione ed estrazione (nucleo completato)

| ID | Task | Diff. | Modello dev | Modello runtime | Criterio di completamento | Stato |
|---|---|---|---|---|---|---|
| T2.1 | Layer LLM: SDK OpenAI-compatible unico, fallback Gemini→Groq, cache in sviluppo | 2 | Sonnet | — | Stesso codice su Gemini, Groq, Anthropic | ✅ |
| T2.2 | Classificatore in 6 classi (`preventivo_macchina`, `preventivo_ricambio`, `permuta`, `richiesta_documentale`, `amministrativa`, `spam`) | 3 | Sonnet | Gemini/Groq (prod: Haiku 4.5) | ≥ 11/12 email del test set corrette | ✅ |
| T2.3 | Estrattore strutturato → oggetto Zod: prodotti, quantità, marca/modello, cliente, urgenza | 4 | Sonnet (ext. thinking) | Gemini Flash (prod: Sonnet 4.6) | Estrazione corretta sui casi facili/medi | ✅ |
| T2.4 | Riconoscimento ricambio da **foto allegata** | 4 | Sonnet | Gemini Flash multimodale | Foto test → categoria corretta + ≥1 candidato | ⏸ rimandato |
| T2.5 | Estrattore permute: marca, modello, anno, ore → scheda per valutazione umana (MAI prezzo automatico) | 3 | Sonnet | Gemini Flash | Scheda permuta completa | ⏸ rimandato |

---

## FASE 3 — Matching e pricing (nucleo completato)

| ID | Task | Diff. | Modello dev | Criterio di completamento | Stato |
|---|---|---|---|---|---|
| T3.1 | Pipeline embeddings: transformers.js + pgvector, re-index incrementale | 3 | Sonnet | Query semantica → risultati sensati | ✅ |
| T3.2 | **Matching ibrido**: codici esatti + full-text + semantico + filtro compatibilità ricambi, score di confidenza | **5** | Opus (design) + Sonnet | ≥ 5/7 estrazioni con prodotto giusto al primo posto | ✅ |
| T3.3 | Motore pricing **deterministico** (zero LLM): listino, fasce, sconto cliente, floor, IVA | 3 | Sonnet | Ricalcolo storico = importi identici | ✅ |
| T3.4 | Confidenza ed escalation: sotto soglia → coda revisione; permute e sconosciuti → sempre escalation | 3 | Sonnet | Email vaga → escalation, zero prezzi generati | ✅ |
| T3.5 | Lookup storico cliente: "quello dell'altra volta", riordini, ultima macchina acquistata | 3 | Sonnet | "riordino quello di gennaio" → prodotto corretto | ⏸ rimandato (senza questo `clienteId` resta non risolto e lo sconto è sempre 0) |

---

## FASE 4 — Generazione output ✅ COMPLETATA

| ID | Task | Diff. | Stato |
|---|---|---|---|
| T4.1 | Bozza email di risposta, tono commerciale italiano; prodotto non trovato → chiede chiarimenti | 2 | ✅ |
| T4.2 | PDF preventivo: template HTML/CSS + Puppeteer | 2 | ✅ |
| T4.3 | Scrittura bozza (testo + PDF) nei Drafts + `preventivi_generati` stato `bozza` | 3 | ✅ verificato dal vivo |

---

## FASE 5 — Interfaccia operatore, RBAC, invio e controllo polling (stima: 7–8 sere) ← **SEI QUI**

> Riferimento visivo e di copy per tutta la fase: `docs/ui-spec.md` + `docs/mockup-dashboard.png`.
> **Ordine di esecuzione:** T5.1 → T5.2 → T5.3 → T5.6 (invio) → T5.5 (job ogni 5 minuti su tutte le caselle). T5.4 innestabile quando serve. La tabella è in ordine di numerazione, non di esecuzione.

| ID | Task | Diff. | Modello dev | Strumenti Claude Code | Criterio di completamento |
|---|---|---|---|---|---|
| T5.1 | **Auth + RBAC**: Auth.js con credenziali, ruoli `admin`/`operatore`. **Filtro di visibilità centralizzato**: un unico helper/middleware che inietta `WHERE casella_id IN (caselle assegnate)` in OGNI query su email e preventivi — mai filtri sparsi nelle pagine. L'autorizzazione admin verificata **server-side su ogni API route**, mai solo nascondendo la UI | **4** | Sonnet (ext. thinking) | Context7 (Auth.js), Postgres MCP | Operatore con 1 casella assegnata non vede in NESSUNA vista dati di altre caselle; chiamata diretta a un'API admin da account operatore → 403 (test automatici dedicati) |
| T5.2 | **Pannello gestione caselle (SOLO admin)**: CRUD caselle — scelta provider, credenziali **cifrate at-rest (AES-256-GCM) e mai rimostrate in chiaro dopo il salvataggio** (chiude il debito aperto da T0.2: colonna `credenziali_cifrate` pronta ma cifratura non implementata), pulsante **"Testa connessione"** prima del salvataggio, configurazione per casella: filtri (`lookback_days`, whitelist mittenti, cartella da leggere), `cartella_drafts`, **`cartella_inviati`** e **parametri di invio — SMTP per le caselle IMAP (host, porta, TLS, utente, password) o scope di invio per Gmail/Graph — cifrati come le credenziali di lettura e usati poi da T5.6**. Il "Testa connessione" verifica sia la lettura sia l'invio. **Matrice di assegnazione operatori ↔ caselle** con effetto immediato sulla visibilità | **4** | Sonnet (ext. thinking) | Context7 (Auth.js), Postgres MCP, Playwright MCP | Admin aggiunge una casella, testa la connessione, assegna un operatore e questi la vede subito; operatore non raggiunge il pannello né via UI né via API; credenziali illeggibili nel DB; il test di connessione fallisce in modo esplicito se mancano i parametri di invio |
| T5.3 | Dashboard operativa (Next.js): coda preventivi per casella, preview email + PDF, azioni **Approva / Modifica / Elimina**, coda escalation con motivo; admin vede tutte le caselle, operatore solo le proprie | 3 | Sonnet | Playwright MCP, skill frontend | Flusso approva/modifica/elimina completo, viste filtrate per ruolo |
| T5.4 | Feedback loop: le correzioni manuali diventano esempi few-shot per estrazione e matching | 4 | Sonnet (ext. thinking) | Postgres MCP | Una correzione migliora il match della successiva email simile |
| T5.5 | **Scheduler del job e controllo da interfaccia**: un unico job globale ogni `POLLING_INTERVAL_MINUTES` minuti (**default 5**) che cicla tutte le caselle attive in sequenza. Interruttore attiva/sospendi **per casella** (una casella sospesa viene saltata dal ciclo), `POLLING_ENABLED` globale da env, pulsante **"Scansiona ora"** in dashboard che lancia subito un giro completo (indispensabile in demo: mandi l'email e la bozza compare, senza aspettare il ciclo). Il job rilegge l'elenco caselle dal DB a ogni giro, senza riavvii. **Robustezza**: lock globale anti-sovrapposizione (se un giro dura più dell'intervallo, il successivo non parte in parallelo), timeout per casella, e **isolamento errore su due livelli — una casella in errore non ferma le altre, un messaggio malformato non ferma la casella** | 3 | Sonnet | Postgres MCP, Playwright MCP | Il job parte ogni 5 minuti e processa tutte le caselle attive in un giro; una casella sospesa dall'admin viene saltata senza riavviare il worker; "Scansiona ora" produce la bozza in pochi secondi; **una casella con credenziali errate e un'email malformata (es. HTML da 30KB che manda il provider LLM in 413) vengono marcate in errore senza bloccare il resto del giro** |
| T5.6 | **Invio del preventivo dalla dashboard**: il modulo legge **dal database** lo stato del preventivo e le credenziali di invio della casella (configurate in T5.2) — nessuna interrogazione alla casella per sapere cosa è già partito. Se lo stato è `inviato` la UI lo mostra come tale, se è `approvato` procede all'invio. Modulo in `apps/web` (MAI in worker/pipeline), transport reale per provider — `gmail.send`, Graph `Mail.Send`, **SMTP per le caselle IMAP** (nuovi campi host/porta/TLS/utente/password cifrati in `caselle_email`, migrazione + UI in T5.2). Dialogo di conferma con destinatario, oggetto e allegato in chiaro. Macchina a stati `bozza → approvato → inviato` con `inviato` **terminale e idempotente**. **APPEND nella cartella Posta inviata** per SMTP (Gmail API e Graph lo fanno da soli), nome cartella configurabile come `cartella_inviati`. Audit completo (chi, quando, destinatario, message-id). `SEND_ENABLED` + `SEND_REDIRECT_TO` per la sicurezza in sviluppo. Rate limit per utente | **4** | Sonnet (ext. thinking) | Context7 (nodemailer, googleapis, msgraph), Postgres MCP, Playwright MCP | Invio reale riuscito a un indirizzo di test e messaggio presente nella Posta inviata della casella; doppio click NON produce due invii; un preventivo con righe "da verificare" ha il pulsante disabilitato; con `SEND_ENABLED=false` nulla parte; ogni invio tracciato in audit |

**Nota su T5.6** — è l'unica azione irreversibile del sistema: merita una sessione di design prima del codice. Il vincolo architetturale (modulo di invio irraggiungibile dal worker) è ciò che tiene in piedi la regola d'oro 2 ora che l'invio esiste: non basta "non chiamarlo dal worker", il worker non deve proprio poterlo importare.

**Nota su T5.5** — il doppio isolamento non è teorico: è esattamente l'incidente registrato in `PROGRESS.md` durante la verifica dal vivo di T4.3 (un'email spam ha bloccato l'intero ciclo prima di raggiungere l'email di test). Va chiuso qui, insieme al cap di lunghezza sul corpo email prima di classify/extract (debito aperto da T2.2/T4.3).

**Nota su T5.2** — il worker deve rileggere la configurazione caselle dal DB a ogni ciclo, così una casella aggiunta, modificata o disattivata dall'admin ha effetto senza riavvii. È la stessa dipendenza che rende possibile T5.5.

---

## FASE 6 — Hardening e demo (stima: 2–3 sere)

| ID | Task | Diff. | Modello dev | Strumenti Claude Code | Criterio di completamento |
|---|---|---|---|---|---|
| T6.1 | Test end-to-end su casella reale: pipeline completa fino ai Drafts, verifica finestra temporale, RBAC e polling configurato | 2 | Sonnet | Playwright MCP, Postgres MCP | Pipeline completa su ≥ 10/12 email senza interventi |
| T6.2 | Logging strutturato, audit trail (chi ha approvato cosa e quando), dashboard KPI (accuracy, fallback rate, tempo email→bozza) | 2 | Haiku | Postgres MCP | KPI calcolati sui dati reali dei test |
| T6.3 | Packaging deploy: Compose di produzione, backup DB automatico, script installazione VPS, README | 2 | Haiku/Sonnet | — | Deploy da zero su VPS pulito in < 30 min |

---

## Percorso residuo

```
T5.1 → T5.2 → T5.3 → T5.6 → T5.5 → T6.1 → T6.2 → T6.3
        (T5.4, T3.5, T2.4, T2.5, T1.2, T1.3 innestabili quando serve)
```

T5.6 (invio) sta subito dopo la dashboard perché è la funzione che chiude il ciclo per l'operatore; T5.5 (polling) viene dopo perché il pulsante "Scansiona ora" vive nella dashboard e il campo intervallo nel pannello admin. Se però ti serve prima per una demo, lo scheduler globale + "Scansiona ora" è scorporabile e si può anticipare subito dopo T5.2.

Con Fase 5 e T6.1 si arriva alla versione installabile dal cliente: circa 2 settimane di lavoro serale. I task che meritano una sessione di design prima del codice: **T5.1** (un errore di visibilità qui è un data leak tra dipendenti), **T5.2** (un errore qui espone le password delle caselle) e **T5.6** (un errore qui manda un preventivo sbagliato a un cliente vero).

## Rischi principali e mitigazioni

1. **Matching ricambi-compatibilità (T3.2)**: dove si concentrano gli errori. Mitigazione: regressione sul test set, threshold di confidenza aggressivo (meglio troppa escalation che un prezzo sbagliato).
2. **RBAC fatto a metà (T5.1)**: filtri di visibilità sparsi nelle pagine = prima o poi una query li dimentica. Mitigazione: filtro centralizzato unico + test automatico che verifica l'isolamento tra operatori.
3. **Credenziali caselle in chiaro (T5.2)**: sono il dato più sensibile del sistema. Mitigazione: AES-256-GCM con chiave in env, mai restituite dalle API dopo il salvataggio, mai nei log, admin check server-side su ogni route di configurazione.
4. **Un'email malformata blocca la casella (T5.5)**: già successo davvero. Mitigazione: isolamento errore per-messaggio + cap di lunghezza sul corpo prima delle chiamate LLM.
5. **Rate limit free tier**: cache LLM in sviluppo (T2.1) + fallback Groq. `POLLING_ENABLED=false` in locale evita di bruciare quota con un job che gira in background durante lo sviluppo.
6. **Free tier e privacy**: mai email reali di terzi sui free tier; `lookback_days=2` e whitelist mittenti limitano l'esposizione della casella di test.
7. **Permute**: l'AI prepara la scheda, l'umano fa il prezzo dell'usato. Sempre.
8. **Invio sbagliato o duplicato (T5.6)**: l'unica azione non annullabile del sistema. Mitigazione: stato `inviato` terminale e idempotente, conferma con destinatario in chiaro, blocco sui preventivi con righe non prezzate, `SEND_ENABLED=false` + redirect in sviluppo, audit di ogni invio, kill switch in produzione.
9. **Scope creep**: WooCommerce, gestionale, CRM, integrazioni ERP → iterazione 2, dopo che la pipeline ha dimostrato affidabilità in demo.
