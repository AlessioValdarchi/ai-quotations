# Piano di sviluppo — Agente AI Preventivi per rivenditore macchine agricole
### v2 — Stack TypeScript, multi-casella con RBAC, finestra temporale configurabile

**Progetto:** sistema che legge più caselle email (Gmail, Outlook, IMAP generico), riconosce le richieste di preventivo (macchine nuove, ricambi/accessori, permute usato), scarica gli allegati, genera una bozza di risposta con prezzi da listino e storico cliente, e la propone all'operatore che può approvarla, modificarla o eliminarla. Visibilità delle caselle regolata da ruoli: l'admin vede tutto, ogni operatore vede solo le caselle a lui assegnate.

**Decisioni architetturali (v2)**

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
| Permessi email | Solo lettura + creazione bozze. MAI invio autonomo | L'agente propone, l'umano invia |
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

> In Claude Code cambi modello con `/model`. Strategia: Sonnet come default, Haiku per i task 1–2, Opus solo per T3.2 e le sessioni di design. Docs: https://docs.claude.com/en/docs/claude-code/overview

---

## Setup iniziale di Claude Code (una sola volta, prima della Fase 0)

1. **`CLAUDE.md` alla radice del monorepo** con: stack TS (Next.js, Drizzle, Zod, Vitest), convenzioni (strict mode, niente `any`, schema Zod condivisi in `packages/shared`), struttura monorepo, e le regole d'oro: *"i prezzi vengono SEMPRE dal database, mai generati dall'LLM"*, *"l'invio email non va MAI implementato"*, *"ogni query sulle email passa dal filtro RBAC centralizzato"*.
2. **MCP server in `.mcp.json`:**
   - **Postgres MCP** — verifica di schema e dati direttamente dal DB (fondamentale da T0.2 in poi)
   - **Context7 MCP** — docs aggiornate di Next.js, Drizzle, imapflow, googleapis, msgraph: riduce le API allucinate
   - **GitHub MCP** — issue/PR se vuoi tracciare i task
   - **Playwright MCP** — dalla Fase 5 per testare la dashboard nel browser
3. **Skill custom** in `.claude/skills/`: `pricing-rules` (regole commerciali) e `email-parsing` (convenzioni di parsing e classi email).
4. **Plugin marketplace** (https://plugins.claude.ai): valuta un plugin di workflow TDD — qui i test di regressione sono vitali.

---

## FASE 0 — Fondamenta (stima: 2–3 sere)

| ID | Task | Diff. | Modello dev | Strumenti Claude Code | Criterio di completamento |
|---|---|---|---|---|---|
| T0.1 | Monorepo (pnpm workspaces): `apps/web` (Next.js), `apps/worker` (Node), `packages/shared` (schema Zod, tipi). Docker Compose (postgres+pgvector, web, worker), `.env.example`, CLAUDE.md | 1 | Haiku | Filesystem, GitHub MCP | `docker compose up` parte, web e worker healthy |
| T0.2 | Schema DB con Drizzle: `prodotti` (macchina/ricambio/accessorio), `compatibilita`, `clienti`, `storico_preventivi`, `email_ricevute`, `preventivi_generati`, `permute` + **`utenti`, `caselle_email`, `assegnazioni_caselle`** (RBAC). Config per casella: provider, credenziali cifrate, `lookback_days`, whitelist mittenti, cartella | 3 | Sonnet | Postgres MCP, Context7 (Drizzle) | Migrazioni applicate, FK e vincoli verificati via Postgres MCP |
| T0.3 | Dati mock settore agricolo: ~30 macchine (trattori, motoseghe, decespugliatori, rasaerba), ~80 ricambi con matrice compatibilità, 10 clienti, 20 preventivi storici, 12+ email di test etichettate (incluse permute e foto ricambi), 2 utenti demo (1 admin, 1 operatore con caselle limitate) | 2 | Sonnet | Postgres MCP | Seed idempotente, query di verifica passano |

**Nota su T0.3**: i testi delle email di test li preparo io quando arriviamo lì — le farai arrivare sulla casella di test da account diversi.

---

## FASE 1 — Ingestione email multi-casella (stima: 3–4 sere)

| ID | Task | Diff. | Modello dev | Strumenti Claude Code | Criterio di completamento |
|---|---|---|---|---|---|
| T1.1 | Interfaccia `MailProvider` (listUnread, fetchMessage, fetchAttachments, createDraft, addLabel) + adapter **IMAP** con imapflow + mailparser. **Applicazione dei filtri per casella: `lookback_days` (SINCE), whitelist mittenti, cartella** | 2 | Sonnet | Context7 (imapflow) | Legge la casella reale rispettando la finestra di 2 giorni; email fuori finestra ignorate |
| T1.2 | Adapter **Gmail API** (googleapis), OAuth2, scope minimi `gmail.readonly` + `gmail.compose` | 3 | Sonnet | Context7 (googleapis) | Stessa suite di test di T1.1 passa su Gmail API |
| T1.3 | Adapter **Microsoft Graph** (Outlook/M365), app Azure, device code flow | 3 | Sonnet | Context7 (msgraph) | Stessa suite passa su Outlook |
| T1.4 | Worker di polling **multi-casella**: ciclo per ogni casella attiva con i suoi filtri, deduplica per Message-ID, retry/riconnessione, salvataggio allegati con path in DB e riferimento alla casella di origine | 3 | Sonnet | Postgres MCP | 2+ caselle processate in parallelo, 24h senza duplicati né crash |

**Ordine**: T1.2 e T1.3 possono slittare dopo la Fase 4 — con T1.1 (IMAP) copri Gmail e quasi tutti i provider per la demo.

---

## FASE 2 — Cervello: classificazione ed estrazione (stima: 4–5 sere)

| ID | Task | Diff. | Modello dev | Modello runtime | Strumenti Claude Code | Criterio di completamento |
|---|---|---|---|---|---|---|
| T2.1 | Layer LLM: SDK OpenAI-compatible unico, provider via env, retry con backoff, fallback Gemini→Groq, logging token/costi, **cache risposte in sviluppo** (risparmia il free tier) | 2 | Sonnet | — | Context7 | Stesso codice gira su Gemini, Groq e (config) Anthropic |
| T2.2 | Classificatore in 6 classi: `preventivo_macchina`, `preventivo_ricambio`, `permuta`, `richiesta_documentale`, `amministrativa`, `spam`. Output validato con Zod | 3 | Sonnet | Gemini Flash o Groq (prod: Haiku 4.5) | Skill `email-parsing` | ≥ 11/12 email del test set classificate correttamente |
| T2.3 | Estrattore strutturato → oggetto Zod: prodotti, quantità, marca/modello, cliente, urgenza, riferimenti a ordini passati | 4 | Sonnet (ext. thinking) | Gemini Flash (prod: Sonnet 4.6) | Skill `email-parsing`, Postgres MCP | Estrazione corretta su tutti i casi facili/medi |
| T2.4 | Riconoscimento ricambio da **foto allegata** | 4 | Sonnet | Gemini Flash multimodale (prod: Sonnet 4.6) | — | Foto test → categoria corretta + ≥1 candidato giusto |
| T2.5 | Estrattore permute: marca, modello, anno, ore → scheda pre-compilata per valutazione umana (MAI prezzo automatico dell'usato) | 3 | Sonnet | Gemini Flash | — | Scheda permuta completa dalla email di test |

---

## FASE 3 — Matching e pricing (il cuore — stima: 5–7 sere)

| ID | Task | Diff. | Modello dev | Modello runtime | Strumenti Claude Code | Criterio di completamento |
|---|---|---|---|---|---|---|
| T3.1 | Pipeline embeddings: transformers.js (multilingual-e5-small) o API Gemini, indicizzazione catalogo in pgvector, re-index incrementale | 3 | Sonnet | Embeddings locali/API free | Postgres MCP, Context7 (pgvector, transformers.js) | "motosega leggera per potatura" → risultati sensati |
| T3.2 | **Matching ibrido**: (a) match esatto codici, (b) full-text marca/modello, (c) semantico, (d) filtro compatibilità ricambi ("catena per MS 231" → solo catene compatibili), score di confidenza combinato | **5** | **Opus (design) + Sonnet (implementazione)** | Embeddings + eventuale rerank LLM | Postgres MCP, skill `pricing-rules`, plugin TDD | ≥ 5/7 estrazioni con prodotto giusto al primo posto |
| T3.3 | Motore pricing **deterministico** (zero LLM): listino, fasce quantità, sconto cliente, floor sconto massimo, IVA, regole hard | 3 | Sonnet | — | Skill `pricing-rules`, Postgres MCP | Ricalcolo storico = importi identici (regressione) |
| T3.4 | Confidenza ed escalation: sotto soglia → coda revisione con motivo; permute e sconosciuti → sempre escalation | 3 | Sonnet | — | — | La email vaga da sconosciuto va in escalation, zero prezzi generati |
| T3.5 | Lookup storico cliente: "quello dell'altra volta", riordini, ultima macchina acquistata (per compatibilità) | 3 | Sonnet | LLM interpreta + SQL risolve | Postgres MCP | "riordino quello di gennaio" → prodotto corretto |

---

## FASE 4 — Generazione output (stima: 3 sere)

| ID | Task | Diff. | Modello dev | Modello runtime | Strumenti Claude Code | Criterio di completamento |
|---|---|---|---|---|---|---|
| T4.1 | Bozza email di risposta: tono commerciale italiano, righe preventivo, disponibilità; se prodotto non trovato → chiede chiarimenti, non inventa | 2 | Sonnet | Gemini Flash (prod: Sonnet 4.6) | — | Bozze corrette per tutte le email non-escalation |
| T4.2 | PDF preventivo: template HTML/CSS + Puppeteer, logo, righe, condizioni, validità | 2 | Haiku/Sonnet | — | Context7 (Puppeteer) | PDF professionale multi-riga |
| T4.3 | Scrittura bozza (testo + PDF) nei Drafts della casella di origine via `MailProvider.createDraft` + stato `in_attesa_approvazione` in DB | 3 | Sonnet | — | — | Bozza visibile nei Drafts della casella reale |

---

## FASE 5 — Interfaccia operatore con RBAC (stima: 4–5 sere)

| ID | Task | Diff. | Modello dev | Strumenti Claude Code | Criterio di completamento |
|---|---|---|---|---|---|
| T5.1 | **Auth + RBAC**: Auth.js con credenziali, ruoli `admin`/`operatore`, gestione assegnazione caselle (solo admin). **Filtro di visibilità centralizzato**: un unico helper/middleware che inietta `WHERE casella_id IN (caselle assegnate)` in OGNI query su email e preventivi — mai filtri sparsi nelle pagine | **4** | Sonnet (ext. thinking) | Context7 (Auth.js), Postgres MCP | Operatore con 1 casella assegnata non vede in NESSUNA vista dati di altre caselle (test automatico dedicato) |
| T5.2 | Dashboard (Next.js): coda preventivi per casella, preview email+PDF, azioni **Approva / Modifica / Elimina**, coda escalation con motivo; admin vede tutte le caselle, pannello admin per utenti/caselle/filtri (`lookback_days`, whitelist) | 3 | Sonnet | Playwright MCP, skill frontend | Flusso approva/modifica/elimina completo; admin configura i filtri da UI |
| T5.3 | Feedback loop: le correzioni manuali diventano esempi few-shot per estrazione e matching | 4 | Sonnet (ext. thinking) | Postgres MCP | Una correzione migliora il match della successiva email simile |

---

## FASE 6 — Hardening e demo (stima: 2–3 sere)

| ID | Task | Diff. | Modello dev | Strumenti Claude Code | Criterio di completamento |
|---|---|---|---|---|---|
| T6.1 | Test end-to-end su casella reale: invio email di test, verifica pipeline completa fino ai Drafts, verifica finestra 2 giorni e RBAC | 2 | Sonnet | Playwright MCP, Postgres MCP | Pipeline completa su ≥ 10/12 email senza interventi |
| T6.2 | Logging strutturato, audit trail (chi ha approvato cosa e quando), dashboard KPI (accuracy, fallback rate, tempo email→bozza) | 2 | Haiku | Postgres MCP | KPI calcolati sui dati reali dei test |
| T6.3 | Packaging deploy: Compose di produzione, backup DB automatico, script installazione VPS, README | 2 | Haiku/Sonnet | — | Deploy da zero su VPS pulito in < 30 min |

---

## Ordine consigliato e percorso critico

```
T0.1 → T0.2 → T0.3 → T1.1 → T1.4 → T2.1 → T2.2 → T2.3 → T3.1 → T3.2 → T3.3 → T3.4 → T4.1 → T4.2 → T4.3 → T5.1 → T5.2 → T6.1
                                      (T2.4, T2.5, T3.5, T5.3, T1.2, T1.3, T6.2, T6.3 innestabili dopo)
```

La **demo minima presentabile** si raggiunge a fine Fase 4 (email vera → bozza nei Drafts): 3–4 settimane di lavoro serale. Con RBAC e dashboard (Fase 5) si arriva alla versione installabile dal cliente: +1–2 settimane. I due task che meritano una sessione di design dedicata prima di scrivere codice: **T3.2** (matching, con Opus) e **T5.1** (RBAC — un errore di visibilità qui è un data leak tra dipendenti).

## Rischi principali e mitigazioni

1. **Matching ricambi-compatibilità (T3.2)**: dove si concentrano gli errori. Mitigazione: regressione sul test set fin dal giorno uno, threshold di confidenza aggressivo (meglio troppa escalation che un prezzo sbagliato).
2. **RBAC fatto a metà (T5.1)**: filtri di visibilità sparsi nelle pagine = prima o poi una query li dimentica. Mitigazione: filtro centralizzato unico + test automatico che verifica l'isolamento tra operatori.
3. **Rate limit free tier**: cache LLM in sviluppo (T2.1) + fallback Groq.
4. **Free tier e privacy**: mai email reali di terzi sui free tier; la finestra `lookback_days=2` e la whitelist mittenti limitano l'esposizione della casella personale in test.
5. **Permute**: l'AI prepara la scheda, l'umano fa il prezzo dell'usato. Sempre.
6. **Scope creep**: WooCommerce, gestionale, CRM → iterazione 2, dopo la demo.
