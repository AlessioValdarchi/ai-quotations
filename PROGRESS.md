# PROGRESS — Agente AI Preventivi

Memoria del progetto tra sessioni. All'inizio di ogni sessione: leggi questo file
e riparti dall'ultimo task. Piano completo: `docs/piano_sviluppo_agente_preventivi_1.md`.

## Stato attuale

**Ultima modifica (fuori piano):** **Corpo risposta editabile** nel dettaglio email — l'operatore
vede/modifica la prosa del corpo; righe+totale restano dal DB (regola d'oro 1). Colonna
`corpo_risposta` (migr. 0009), valorizzata dalla pipeline con la prosa LLM (chiude il debito T5.3).
Commit `c43d6fa`. **Verifica dal vivo lato utente** (unit+build verdi). Vedi voce nel Log.
Prima: due **fix Docker** — `.dockerignore` (context 977MB→~30MB + segreti fuori dall'immagine,
`51d0deb`) e **Chromium in container** (`shm_size 512m` + `--disable-dev-shm-usage`, risolve il
timeout di "Scansiona ora", `064ac9e`).

**Ultimo task (piano) completato:** **T1.3 — Microsoft Graph** (Outlook/M365). Provider `microsoft`
accanto a IMAP/Gmail dietro le interfacce esistenti: `GraphMailProvider` (raw fetch, **no SDK**) +
`GraphMailSender`, refresh-token grant con cache in `oauth.ts`, factory/builder wired, form admin +
test-connection + CLI `graph:authorize`. Credenziali OAuth (`+tenantId`) come JSON cifrato in
`credenziali_cifrate` (no migrazione). Unit test verdi (**shared 232 · worker 28 · web 64 · build web
verde**). **⚠️ E2E live NON verificato** (serve app Azure AD + refresh token via `pnpm graph:authorize`).
Commit `c8eade1`. Vedi voce nel Log.

**Task precedente:** **T1.2 — Gmail API** (adapter `MailProvider` + sender OAuth + fondazione OAuth).
Spec condivisa T1.2/T1.3: `docs/superpowers/specs/2026-07-25-t1.2-t1.3-oauth-gmail-graph-design.md`.
Vedi voce nel Log. **IMAP resta di prima classe e immutato** (Aruba/PEC/generic).

**Modifica precedente (fuori piano):** Content store **MinIO** (S3) per allegati + PDF — verificato dal
vivo (put/get reale, download route RBAC via HTTP). Vedi voce nel Log.

**Prima di T1.2:** T5.6 — Invio del preventivo (slice #1: **SMTP**), invio reale verificato dal vivo.

**Prossimo task previsto:** **T6.1** (versione installabile) — Fase 5 completa + i tre adapter posta
pronti. In alternativa gli innestabili: T5.4/T2.4/T2.5/T3.5. Modello da decidere all'apertura (diff
variabile). Tutti e tre i provider posta (imap/gmail/microsoft) ora presenti dietro le interfacce.

---

## Log task

### ✅ Feature — Corpo risposta editabile nel dettaglio (fuori piano, richiesta utente) — 2026-07-26
Sviluppato in Opus, TDD inline (task singolo, no SDD). L'operatore vede e modifica il **testo di
accompagnamento** (prosa) del corpo email dal dettaglio preventivo. **Regola d'oro 1**: editabile SOLO
la prosa (intro/note/chiusura); righe+totale generati dal DB e appesi in automatico, mai prezzi a mano.
PDF sempre autoritativo. Decisione presa con l'utente (Opzione A via `AskUserQuestion`).

**Componenti (commit `c43d6fa`):**
- Colonna `preventivi_generati.corpo_risposta text` nullable (migrazione **0009**, applicata al DB).
- `DraftEmail.prosa` esposta da `generateDraftEmail` (intro+chiusura, senza tabella prezzi).
- `buildQuoteEmail(meta, righe, corpoProsa?)`: testo = prosa (o `DEFAULT_CORPO_RISPOSTA` se null) +
  blocco prezzi dal DB. `composeQuoteEmail` legge e passa `corpo_risposta` → invio (T5.6) e rigen
  bozza (T5.3) lo usano da soli.
- Pipeline persiste `draft.prosa` in `corpo_risposta` alla creazione → **chiude il debito T5.3** (la
  prosa LLM non si perde più su rigenerazione).
- `updateCorpoRisposta` (RBAC `assertPreventivoVisibile`, blocco su stato `inviato`/`eliminato`, audit
  `modifica_corpo_risposta`); wrapper action `updateCorpoRispostaAction` (ritorna messaggio, non lancia).
- UI: `EditCorpoRisposta` (client) nel dettaglio — textarea editabile (bozza/approvato) o read-only
  (inviato). Salva persiste; la bozza mailbox si allinea al prossimo invio/rigenerazione (come modifica
  righe: non regenera al salvataggio, evita di accoppiare l'edit a Puppeteer).

**Criterio** → ✅ **unit + build**: shared 232 · web 69 · `next build` verde. Test nuovi: prosa in
draft, persist in pipeline, compose prosa/default (prezzi sempre dal DB), `updateCorpoRisposta` (persist
+ blocco inviato/eliminato). **⚠️ Verifica dal vivo nel browser lasciata all'utente.**

**Debiti aperti:** bozza mailbox non auto-allineata al salvataggio testo (per scelta; si allinea a
invio/rigen); preventivi seed con `corpo_risposta` NULL → template default (non backfillati).

---

### ✅ Fix — Docker: build context + Chromium in container — 2026-07-26
Due fix all'infrastruttura Docker (a valle di T1.3, provando lo stack in container su una Docker VM da
~2.8GB RAM):
- **`.dockerignore`** (`51d0deb`): non escludeva `.cache` → il modello embeddings e5-small (~465MB in
  `packages/shared/.cache` e `apps/worker/.cache`) finiva nel build context (977MB, 94s a trasferirlo) e
  via `COPY . .` nell'immagine; inoltre `.env` (segreti) veniva cotto nell'immagine. Ora esclusi `.cache`,
  `.env*` (tranne `.env.example`), `.superpowers`, `.claude`, `page-2026*`, `/data`. **Context 977MB→~30MB
  (94s→3.6s), immagine web 4.87GB→3.42GB, nessun segreto.** A bassa RAM: costruire le immagini una alla
  volta (`docker compose up --build` le fa in parallelo → OOM).
- **Chromium/Puppeteer in container** (`064ac9e`): "Scansiona ora" andava in timeout perché nel worker
  Chromium non partiva (`Timed out … waiting for the WS endpoint URL`). Causa: `/dev/shm` del container =
  64MB (default) → Chromium crasha all'avvio → 30s persi per email → la casella sfora il timeout 120s e
  `/scan` sfora il fetch web (120s). Fix: **`shm_size: 512m`** su worker+web (attivo senza rebuild,
  verificato `LAUNCH OK Chrome/150`) + args `--disable-dev-shm-usage`/`--disable-gpu` in `generate-pdf.ts`
  (durevole, effettivo al prossimo rebuild). `/scan` ora ritorna `{"status":"ran"}` pulito.

**Debito aperto:** `/scan` è sincrono con timeout 120s (debito T5.5) — con una casella che ha *molte*
email non lette può ancora sforare (non fatale: il worker prosegue, refresh dashboard). Da valutare
202+async se dà fastidio.

---

### ✅ T1.3 — Adapter Microsoft Graph (Outlook/M365) — 2026-07-25
Sviluppato in Opus (tuo override; piano dava Sonnet per diff 3), TDD stretto, mirror della suite T1.2.
Segue la spec condivisa `docs/superpowers/specs/2026-07-25-t1.2-t1.3-oauth-gmail-graph-design.md` (§10
step 2). **Due deviazioni approvate da te via AskUserQuestion prima di scrivere codice.** Unit verdi
(**shared 232 · worker 28 · web 64**), `next build` verde. Commit `c8eade1`. **IMAP/Gmail immutati.**

**Componenti:**
- **Fondazione token** (`oauth.ts`): `GraphCredentialsSchema` (`clientId/clientSecret/refreshToken/
  tenantId`), `parseGraphCredentials`, `getGraphAccessToken` — **refresh-token grant via `fetch`** al
  token endpoint del tenant, cache in-memory per scadenza (chiave = refresh token, buffer 60s). Niente
  `@azure/msal-node`. Diversamente da Gmail (OAuth2Client auto-refresh), qui il refresh è a mano.
- **`GraphMailProvider`** (`graph-adapter.ts`): helper `graphFetch<T>` (Bearer, base `/me`, 202/204→
  undefined, non-2xx→throw), 6 metodi `MailProvider`. Filtri al fetch (`isRead eq false and
  receivedDateTime ge {since}` + mailFolder + `from/emailAddress/address eq` whitelist, `$filter`
  con `encodeURIComponent` = %20 non `+`), allegati via `contentBytes` (solo `fileAttachment`),
  meta allegati in `fetchMessage` (2ª GET `$select` senza byte, parità Gmail/IMAP), `addLabel(\Seen)`→
  `PATCH isRead:true`. `buildGraphMessage` (message JSON) condiviso adapter↔sender.
- **Factory/builder**: `create-provider.ts` branch `microsoft`→`GraphMailProvider`; `build-mail-sender.ts`
  branch `microsoft`→`GraphMailSender` (rimossi i throw T1.3; guard `never` intatta).
- **`GraphMailSender`** (`apps/web/.../graph-sender.ts`): **crea messaggio → legge `internetMessageId` →
  `POST /me/messages/{id}/send`** (Graph salva da solo in Posta inviata, niente APPEND). `send-quote.ts`
  invariato. **Regola d'oro 2 intatta** (invio solo in apps/web).
- **Form admin + service + test-connection** per `microsoft`: `oauthTenantId` + `buildGraphCredentialJson`,
  validazione Zod su create/update (simmetrica a gmail, incluso rifiuto se manca `tenantId`); guard
  cambio-provider riusata; fieldset Outlook col campo **Tenant ID** condizionale (`OAuthCredentialFields`
  generalizza `GmailCredentialFields`); probe `GET /me` (rimpiazza stub "non supportato").
- **CLI** `graph:authorize` (auth-code flow, redirect `nativeclient`, scope `offline_access
  Mail.ReadWrite Mail.Send`) → stampa il refresh token da incollare nel form.

**Deviazioni approvate:**
1. **Raw fetch, no `@microsoft/microsoft-graph-client`** (spec §6 lo elencava). ~6 chiamate REST banali,
   il token layer già usa fetch → helper `graphFetch` ~20 righe, zero nuove dip.
2. **Message-id invio**: `POST /me/sendMail` dà 202 senza body → passaggio dalla bozza per ottenere
   l'`internetMessageId` reale (2 chiamate). La spec §4 lo dava per scontato, Graph no.

**Criterio piano** ("stessa suite di T1.1 passa su Outlook") → ✅ **a livello unit**: `GraphMailProvider`
implementa lo stesso `MailProvider` con test che rispecchiano IMAP/Gmail (list/fetch/attachments/draft/
delete/addLabel + filtri + `buildGraphMessage`). Test nuovi ~23 (5 oauth graph, 11 graph-adapter, 2
graph-sender, 4 service, 1 factory, 2 test-connection microsoft, +schema).

**⚠️ E2E live NON verificato:** richiede il TUO setup Azure — app registrata **multi-tenant + account
personali**, redirect `nativeclient` tra "Mobile and desktop applications", refresh token via
`pnpm --filter @ai-quotations/shared graph:authorize` (env `GRAPH_CLIENT_ID/SECRET/TENANT_ID`), poi
casella `microsoft` dal pannello. Senza, la verifica si ferma a unit + build.

**Debiti aperti:**
- **Live OAuth non testato** (dipende dal setup Azure dell'utente).
- `internetMessageId` preso dalla **bozza** pre-send: se Graph lo riscrivesse all'invio, l'id in audit è
  quello della bozza (`ponytail:` in codice; upgrade = re-GET del sent item).
- `test-connection` microsoft: `send.ok = read.ok` (un token copre Mail.ReadWrite+Mail.Send), come gmail.
- `getGraphAccessToken`: se refresh scaduto/revocato l'errore risale come errore casella (badge "Errore",
  isolamento T1.4/T5.5) — nessun crash del giro.
- Container docker web/worker restano build pre-T1.2/T1.3 (per stack aggiornato: `docker compose up -d --build`).

---

### ✅ T1.2 — Adapter Gmail API (lettura + bozza + invio OAuth) — 2026-07-25
Ripreso fuori ordine su tua richiesta (piano lo dava "innestabile dopo la Fase 4"). Sviluppato in Opus
(tuo override; piano dava Sonnet per diff 3) con **Subagent-Driven Development**: brainstorming → spec →
piano (7 task) → esecuzione con fresh subagent per task + review (spec+qualità) + fix loop, poi review
whole-branch (Opus) = **Ready to merge**. Scope ampliato con te: **anche invio OAuth**, non solo il
read/draft del piano base. **IMAP resta di prima classe e immutato** (copre Aruba/PEC/generic).

**Componenti (commit `bd6a642`→`74d0cf6`):**
- **Fondazione OAuth** (`packages/shared/src/mail/oauth.ts`): `GmailCredentialsSchema` (Zod),
  `parseGmailCredentials`, `gmailClientFor` (OAuth2Client + refresh automatico via `google-auth-library`).
- **`GmailMailProvider`** (`gmail-adapter.ts`): 6 metodi `MailProvider`. Filtri al fetch
  (`is:unread newer_than:Nd` + `label:{cartella}` + `from:(whitelist)`), `\Seen`→removeLabel `UNREAD`,
  allegati anche **inline** (`body.data` senza `attachmentId`), multi-destinatario nel `To`.
- **Factory** (`create-provider.ts`): `createMailProvider(casella)` → imap|gmail, `microsoft`→throw
  (T1.3), guard esaustività `never`. Poller (`mail-poller.ts`) ricablato sulla factory; rimosso il
  vecchio `buildProviderConfig` + `decrypt-credentials.ts` morto.
- **`GmailMailSender`** (`apps/web/src/lib/send/gmail-sender.ts`) + `build-mail-sender.ts`
  (`buildMailSenderForPreventivo` sceglie SMTP|Gmail per provider, con guard `never`): invio via
  `messages.send`, **Gmail salva da solo in Posta inviata** → niente APPEND. `send-quote.ts` (macchina
  a stati, SEND_ENABLED/redirect) invariato: cambia solo il builder. **Regola d'oro 2 intatta.**
- **MIME builder condiviso** (`mime.ts`) estratto da `imap-adapter.ts` (comportamento IMAP preservato,
  18/18 test invariati).
- **Form admin + service + testa-connessione** per `gmail`: credenziali OAuth serializzate in JSON e
  cifrate in `credenziali_cifrate` (riuso macchina T5.2: cifra-in-create, mantieni-se-vuoto, mask-in-view);
  **guard su cambio-provider** (rifiuta 400 se cambi provider senza reinserire le credenziali, entrambe le
  direzioni); probe reale gmail (`getProfile`). Regola d'oro 4/7 rispettate (validazione JSON anche su update).
- **Helper CLI** `gmail:authorize` (`gmail-authorize.ts`): consenso una-tantum → stampa il refresh token
  da incollare nel form. Scope `gmail.modify`+`gmail.compose`+`gmail.send`.
- Dep: `@googleapis/gmail` (non l'ombrello) + `google-auth-library`; entrambe in `serverExternalPackages`.

**Criterio piano** ("stessa suite di T1.1 passa su Gmail API") → ✅ **a livello unit**: `GmailMailProvider`
implementa lo stesso `MailProvider` con test che rispecchiano l'IMAP adapter. Test nuovi ~30; totale
**shared 209 · worker 28 · web 62**, `next build` verde.

**⚠️ E2E live NON verificato** (a differenza dei task precedenti): richiede il TUO setup — progetto Google
Cloud + OAuth client + consent screen, refresh token via `pnpm --filter @ai-quotations/shared gmail:authorize`,
poi casella `gmail` dal pannello. Senza, la verifica si ferma a unit + build.

**Decisioni prese:** invio OAuth incluso nello scope (non solo read/draft); credenziali dal form admin
(no consenso in-app/redirect — l'admin porta clientId/secret/refreshToken); `@googleapis/gmail` split;
token Gmail via OAuth2Client auto-refresh (il `getAccessToken` a cache dello spec serve al path Graph, T1.3).

**Debiti aperti:**
- **Live OAuth non testato** (dipende dal setup Google dell'utente).
- Minor deferiti: message-id Gmail = id interno, non header RFC `Message-ID`; `test-connection` gmail
  `send.ok = read.ok` (ponytail, upgrade = probe drafts); `updateCasella` read-then-write non transazionale
  (admin, bassa concorrenza); test hygiene (assert su arg OAuth2Client, branch addLabel invalido).
- Container docker `web`/`worker` restano build pre-T1.2 (per stack aggiornato: `docker compose up -d --build`).

---

### ✅ Modifica — Content store MinIO (S3) per allegati + PDF (fuori piano, richiesta utente) — 2026-07-25
Gli allegati/PDF venivano scritti su filesystem: in Docker su volume `attachments_data`, ma in **dev
locale** (`ATTACHMENTS_DIR=./data/attachments`) finivano **nei sorgenti** (`apps/worker/data/`). Scelto
con l'utente (`AskUserQuestion`) un **object-store dedicato MinIO** (cambio stack approvato) al posto di
soluzioni più leggere. Sviluppato in Opus (override utente), TDD. **262/262 test** (3 nuovi), `next build`
verde, **verificato dal vivo E2E** (MinIO + Postgres reali, aws-sdk non mockato).

**Scoperta contro-intuitiva:** il "recupero" lato byte **non esisteva** — l'invio **rigenera** il PDF dal
DB ([compose-quote-email.ts](apps/web/src/lib/compose-quote-email.ts)), la dashboard mostrava solo i
filename senza link. Quindi migrare le scritture era quasi tutto; il "recupero da modificare" è diventato
**costruirlo** (route di download).

**Nuovo:**
- `packages/shared/src/storage/` (export `./storage`): client S3 lazy (MinIO via `S3_ENDPOINT`+path-style),
  `putObject/getObject/deleteObject`, **bucket auto-creato lazy** (`ensureBucket`, no sidecar `mc`). Nessuna
  interfaccia (una impl — ponytail). Dep `@aws-sdk/client-s3`. **La colonna `path`/`pdf_path` ora contiene
  la chiave dell'oggetto, non un path su disco** (nessuna migrazione DB).
- **3 scritture migrate** `writeFile`→`putObject`: allegati ([mail-poller.ts](apps/worker/src/mail-poller.ts),
  chiave `allegati/{casella}/{email}/{file}`), PDF pipeline ([generate-quote.ts](packages/shared/src/pipeline/generate-quote.ts),
  `preventivi/{casella}/{file}`), rigen PDF web ([preventivo-draft.ts](apps/web/src/lib/preventivo-draft.ts)).
  Rimosso il parametro `attachmentsDir` (ora morto) da tutta la catena poller.
- **Route download** `GET /api/allegati/[id]`: autenticata + **RBAC via `casellaScopeFilter`** (fail-closed
  → 404 se casella non tua), **proxy** da S3 (no presigned URL, che scavalcherebbe l'RBAC). Filename allegati
  ora **link di download** nella dashboard ([email/[id]/page.tsx](apps/web/src/app/email/[id]/page.tsx)).
- **Infra:** service `minio` (:9000/:9001) + volume `minio_data` in compose; env `S3_*` su web+worker;
  rimossi `attachments_data`/`ATTACHMENTS_DIR`; `@aws-sdk/client-s3` in `serverExternalPackages`; `.env.example`.

**Verificato dal vivo:**
- `ensureBucket` crea `attachments` al 1° put; 2 PDF residui migrati dai sorgenti a MinIO **round-trip
  byte-identico** (68974B/71714B); `pdf_path` repuntato a chiave S3; healthcheck MinIO `mc ready local` healthy.
- Route via HTTP (Auth.js reale + cookie): non-auth→**307**; admin→**200** (68974B, `application/pdf`,
  `%PDF-1.4`, `Content-Disposition: attachment`); **operatore non assegnato→404** (RBAC fail-closed sulla route).

**Debiti risolti:** file PDF rimossi dai sorgenti (`apps/worker/data/` cancellata); righe stale migrate;
retrieval UI (link download); `.gitignore` ripulito (voci morte); `.env` locale con `S3_*`.

**Debiti aperti:**
- **Container `web`/`worker` = build vecchio (pre-MinIO)**: verifica su `next start` del build fresco +
  MinIO/Postgres reali. Per stack in-container serve `docker compose up -d --build` (rischio OOM a 6GB → una
  immagine per volta).
- PDF preventivo archiviato su S3 ma **senza route di download** (esce via email/Drafts) — scelta, non debito.
- `deleteObject` esiste ma **non chiamato** su elimina preventivo (il soft-delete conserva, come prima con i file).

Test nuovi: 3 (storage: create-bucket/no-ricrea/getObject→Buffer). 2 test aggiornati (mail-poller, generate-quote:
asseriscono `putObject`+chiave S3, non più `writeFile`).

---

### ✅ Fix — Docker: stack completo funzionante (Puppeteer + onnxruntime) — 2026-07-25
Le immagini web/worker erano ferme al build pre-T5.5 e, ricostruendole, saltavano fuori due
incompatibilità mai emerse prima (i container app non erano mai stati eseguiti davvero con la
pipeline). Risolte in `apps/*/Dockerfile` + `docker-compose.yml` (commit `5cea24c`):
- **worker su base Debian (`node:22-slim`)**: `onnxruntime-node` (embeddings T3.1) usa binari
  **glibc**, non gira su alpine/musl — `gcompat` non basta (manca `__vsnprintf_chk`). Debian ha
  glibc vera → `require('onnxruntime-node')` OK.
- **Chromium di sistema per Puppeteer** (PDF preventivo): `apt install chromium` (worker Debian) /
  `apk add chromium` (web alpine) + `PUPPETEER_EXECUTABLE_PATH` + `PUPPETEER_SKIP_DOWNLOAD` (il
  Chromium bundled è glibc, non gira su alpine).
- **onnxruntime salta i provider GPU/CUDA** (`ONNXRUNTIME_NODE_INSTALL_CUDA=skip`): ~400MB inutili
  la cui estrazione mandava in **OOM** il build (WSL/Docker su un host da 5,9 GB RAM).
- **`WS_NO_BUFFER_UTIL=1`** nel compose (web+worker): masking `ws` in JS, evita la rottura nativa
  di `bufferutil` (Puppeteer via CDP).

**Verificato dal vivo**: `docker compose up -d --build` → postgres+web+worker **healthy**, `ONNX OK`
in immagine, Chromium 150 ok, web→worker (`http://worker:3001/health`) raggiungibile → "Scansiona
ora" operativo. Nota ambiente: **6 GB RAM sono al limite** — build una immagine alla volta
(sequenziale) e sotto carico il demone può riavviarsi; i dati restano sul volume postgres.

---

### ✅ T5.6 — Invio del preventivo (slice #1: SMTP) — 2026-07-25
Sviluppato in Opus (tuo override; piano dava Sonnet ext.), TDD stretto, dopo una **sessione di
brainstorming** (spec in `docs/superpowers/specs/2026-07-24-t5.6-invio-smtp-design.md`). **259/259
test** (20 nuovi), `next build` verde, **invio reale verificato dal vivo**.

**Decomposizione decisa con te:** volevi "tutti e tre i transport reali con OAuth completo" —
sono 3 sottosistemi che il piano separa (T5.6 invio, T1.2 Gmail API, T1.3 Graph, ognuno con
fondazione OAuth). Decomposto a fette: **questa = Invio SMTP** (testabile subito), Gmail/Graph
dopo, dietro l'interfaccia `MailSender` già predisposta.

**Vincolo portante (regola d'oro 2):** modulo invio **solo in `apps/web`** (`src/lib/send/`), il
worker non può importarlo; `MailProvider` di shared NON ha `send`. nodemailer + imapflow dep dirette
di web (serverExternalPackages già ok).

**Schema (migrazione 0008):** `stato_preventivo` += `inviato`; colonne `inviato_message_id`/`inviato_at`.

**Componenti:**
- `MailSender` (interfaccia) + `SmtpMailSender`: compone il MIME una volta (streamTransport),
  invia via SMTP reale (nodemailer), **APPEND dello stesso MIME in `cartella_inviati`** (imapflow,
  best-effort — email già partita). Gmail/Graph fuori scope.
- `inviaPreventivo` (orchestratore, `SendDb` come `PollerDb` per testabilità): RBAC → stato → righe
  prezzate → rate limit → SEND_ENABLED → **sender validato pre-claim** → **claim condizionale
  approvato→inviato** (idempotente, no doppio invio) → send → finalize+audit; **revert ad approvato
  + audit `invio_fallito`** su errore.
- `composeQuoteEmail` estratto da `regenerateDraftFor` (testo/PDF deterministici da DB, condiviso).
- Rate limit durevole da `audit_log` (conteggio `inviato`/minuto), nessuna tabella nuova.
- UI: bottone Invia con **conferma (destinatario in chiaro)**, badge/colonna "Inviato", azioni
  nascoste su stato terminale. `inviaAction` non lancia mai al client (ritorna messaggio).
- env: `SEND_ENABLED` (default false), `SEND_REDIRECT_TO`, `SEND_RATE_LIMIT_PER_MIN`.

**Criterio piano → ✅ verificato dal vivo (browser + Gmail reale):**
- SEND_ENABLED=false → "Invio disabilitato", stato invariato ✓.
- Riga da verificare → pulsante disabilitato ✓ (email 20).
- **Invio reale**: casella configurata SMTP dal pannello admin (App Password cifrata `v1:…`),
  preventivo email 19 → SMTP `smtp.gmail.com:465` → message-id reale `<…@gmail.com>`, stato→`inviato`,
  redirect a `valdanito994@gmail.com` (mai al cliente finto), **messaggio in [Gmail]/Posta inviata**
  (verificato via IMAP), badge "Inviato", azioni sparite ✓.
- Doppio invio impedito: claim idempotente + UI nasconde le azioni; 1 sola copia in Sent ✓.
- Audit: `inviato` (destinatario+message-id) **e** `invio_fallito` del 1° tentativo ✓.

**Problema reale trovato dal vivo:** `generateQuotePdf` (Puppeteer→ws→`bufferutil`) fallisce in
questo dev-env con "bufferUtil.mask is not a function" → il 1° invio è fallito **ma la macchina a
stati ha retto** (revert ad `approvato`, audit `invio_fallito`), il 2° con `WS_NO_BUFFER_UTIL=1` è
riuscito. Flag aggiunto a `.env.example` (workaround dev; in Docker/Linux non serve). Stesso rischio
valeva già per la rigenerazione bozza T5.3.

Test nuovi: 20 (compose 5, smtp-sender 3, send-quote 11, deriveColonna 1). Commit `88c436a`.

**Debiti aperti:**
- Finestra minima claim↔send se il processo crasha (`ponytail:` in codice): preventivo resta
  `inviato` senza email, recuperabile a mano.
- APPEND in inviati best-effort (se fallisce, email partita ma non archiviata — loggato, no ritento).
- **Gmail per SMTP salva già in Sent da solo** + il nostro APPEND: possibile doppia copia su Gmail
  (nel test ne è comparsa 1 sola — dedup per message-id). Per provider Gmail via SMTP valutare di
  saltare l'APPEND.
- Errori tsc pre-esistenti in `route.test.ts`/`admin-route.test.ts` (non nostri, `next build` non li controlla).
- Warning peer `nodemailer` v6 vs next-auth v7/8 (Email provider non usato, benigno).
- Preventivo email 19 ora `inviato` (test reale) — stato veritiero, non ripristinato.

---

### ✅ T5.5 — Scheduler polling + controllo da interfaccia — 2026-07-24
Anticipato prima di T5.6 (tua scelta). Sviluppato in Opus (tuo override; il piano dava Sonnet
per diff 3), TDD stretto. **239/239 test** (14 nuovi), `next build` verde (14 route), typecheck
worker OK. **Verificato dal vivo end-to-end nel browser** (Playwright, server dev locali).

**Cosa esisteva già (riusato, non ricostruito):** isolamento errore per-casella liv.1 (T1.4),
sospensione per-casella (`attiva` + checkbox admin T5.2), stato Attiva/Sospesa/Errore **derivato**
(T5.2), colonne `ultimo_errore`/`ultimo_poll_at` (esistevano, mai scritte), loop `setInterval`.

**Nuovo (il delta T5.5):**
- **Lock globale anti-overlap** (`apps/worker/src/scan-runner.ts`, `createScanRunner().runIfIdle`):
  un solo giro alla volta nel processo worker; giro schedulato e "Scansiona ora" condividono il
  lock. `ponytail:` monoprocesso, advisory lock Postgres se il worker va in più repliche.
- **Isolamento errore liv.2 per-messaggio** (`mail-poller.ts`): try/catch attorno al corpo del
  loop → un messaggio malformato (es. HTML 30KB→413) viene loggato, marcato `\Seen` (niente
  riprocessamento infinito) e si passa al successivo. **Chiude l'incidente reale T4.3.**
- **Cap lunghezza corpo pre-LLM** (`capEmailBody`, default `MAX_EMAIL_BODY_CHARS=20000`): taglia
  il corpo prima di classify/extract. **Chiude il debito T2.2/T4.3.**
- **Timeout per-casella** (`withTimeout` in `packages/shared/src/retry.ts`, default 120s).
- **`recordPollResult`** (`mail-poller-db.ts`): scrive `ultimo_poll_at` sempre, `ultimo_errore`
  su fallimento (null azzera) → alimenta il badge stato del pannello admin.
- **`POLLING_ENABLED`** (gate SOLO il loop automatico, non `/scan`) + rinomino
  `POLL_INTERVAL_MS`→`POLLING_INTERVAL_MINUTES` (default 5). `.env.example`+compose.
- **"Scansiona ora"**: endpoint worker `POST /scan` (usa lo stesso lock) + server action web che
  lo chiama e revalida. Nuovo `WORKER_INTERNAL_URL`. **Decisione architetturale**: il trigger passa
  dal worker via HTTP (rete interna), NON esegue la pipeline in-process nel web → il lock vive in
  un solo processo, zero duplicazione, nessun lock cross-processo.
- Compose worker: aggiunto il blocco chiavi LLM (il worker esegue la pipeline; mancavano).

**Criterio piano** → ✅ **verificato dal vivo** (Playwright su web dev + worker locale + Postgres):
- **"Scansiona ora" web→worker**: click nel browser → `ultimo_poll_at` di tutte le caselle avanza
  (server action raggiunge il worker, giro eseguito, DB scritto).
- **Casella sospesa dall'admin saltata**: sospesa "Ricambi" dal pannello (checkbox Attiva) → al
  giro successivo il suo `ultimo_poll_at` resta **congelato** mentre le altre avanzano, senza
  riavviare il worker (`getActiveCaselle` rilegge il DB per giro). Ripristinata a fine test.
- **Isolamento liv.1 dal vivo**: casella 1 (Gmail reale) processata OK mentre caselle 2/3
  (host mancante) marcate "Errore" col messaggio esatto — nessuna blocca le altre; il pannello
  admin mostra i badge Attiva/Errore + "Ultimo controllo".
- **Giro schedulato automatico**: worker con `POLLING_ENABLED=true`, `POLLING_INTERVAL_MINUTES=1`
  → giro al boot + tick automatico dopo ~60s (`21:12:17`→`21:13:19`), senza `/scan` manuale.
- **Isolamento liv.2 + cap 413**: coperti da test automatici (mail-poller).

**Decisioni prese:** trigger via HTTP `/scan` (non pipeline in-process nel web); `POLLING_ENABLED`
spegne solo il loop automatico (Scansiona ora funziona anche a loop off — utile in dev senza
bruciare quota); poison message → `\Seen` su qualunque errore per-messaggio (`ponytail:` trade-off
transiente/poison annotato).

**Debiti aperti:**
- **Container compose = build vecchio (pre-T5.5)**: per demo E2E in-container serve
  `docker compose up --build`. La verifica dal vivo è stata fatta su server dev locali (stesso codice).
- **`/scan` blocca fino a fine giro** (`ponytail:` ok alla scala demo; 202+async se i giri si allungano).
- **Timeout per-casella non annulla la socket IMAP** sottostante (`ponytail:` su `withTimeout`).
- Colonna "Inviati" ancora "Approvati" (stato `inviato` arriva con T5.6).
- **Postgres si ferma tra sessioni** (già noto T3.1): durante il test il container è uscito e va
  riavviato (`docker start ai-quotations-postgres`) — succede a inizio sessione.

---

### ✅ T5.3 — Dashboard operativa — 2026-07-24
Sviluppato in Opus (tuo override), TDD stretto. **220/220 test**, `next build` verde (14 route),
verifiche dal vivo (RBAC isolation su DB + flusso completo nel browser Playwright + audit).
CRUD utenti folto dentro T5.3 (tua scelta esplicita).

**Schema** (migrazione 0006): `righe_preventivo` (righe persistite per la modifica per riga;
prezzo dal motore T3.3, riga irrisolta → `da_verificare` col motivo) + `audit_log` (chi/cosa/
quando, esteso poi da T5.6/T6.2).

**Layer dati RBAC** (`apps/web/src/lib/dashboard-data.ts`): `listQueue`/`getEmailDetail`/
`listVisibleCaselle` passano SEMPRE da `casellaScopeFilter` (enforcement T5.1); `deriveColonna`
+ `assertCasellaVisibile` puri, fail closed (7 test). **È il punto di enforcement che il piano
temeva** (rischio #2) — ora onorato.

**UI**: dashboard `/` (selettore casella = solo assegnate + "Tutte", 4 KPI, colonne ricevute/
pronti/approvati/da_verificare, empty state); `/email/[id]` due pannelli (originale | preventivo
con righe prezzo/da_verificare, totale) + guard casella; azioni via server actions.

**Azioni** (`preventivo-actions.ts`): `approva` (blocco se righe da verificare — regola d'oro 2),
`elimina` (soft delete), `updateRiga` (ricalcolo deterministico T3.3, sconto entro floor +
motivazione obbligatoria, audit). `validateSconto` (4 test).

**CRUD utenti** (`shared/caselle/users.ts`): `createUtente` (password hashata via T5.1),
`updateRuolo`, `deleteUtente`; API `/api/admin/utenti` POST + `/[id]` PATCH/DELETE; form
"Aggiungi utente" + cambio ruolo + elimina nel tab Utenti (3 test).

**Criterio piano** "flusso approva/modifica/elimina completo, viste filtrate per ruolo" → ✅:
- RBAC dal vivo: operatore NON vede un'email in "Ricambi" (non assegnata), admin sì (coda 3 vs 4).
- Browser: operatore → dashboard selettore solo "Preventivi Macchine" → dettaglio → Approva
  (bozza→approvato, verificato) → preventivo con riga irrisolta ha Approva disabilitato e
  "da verificare" al posto del prezzo → audit_log registra l'approvazione.
Test nuovi: 15 (7 dashboard-data, 4 validateSconto, 3 users, 1 schema).

**Debiti CHIUSI in follow-up (stessa sessione, commit `1a67d12`+`3345718`):**
- ✅ **Pipeline persiste `righe_preventivo`**: `processQuoteEmail` ora salva le righe (la
  modifica funziona su email reali, non solo seed) + il riferimento bozza (`draft_uid`/
  `draft_folder`, migrazione 0007) per ritrovare la bozza.
- ✅ **Modifica completa**: `sostituisciProdotto` (ricerca catalogo `/api/catalogo`),
  `aggiungiRiga`, `rimuoviRiga` — ricalcolo deterministico T3.3 + audit. UI `ModificaRighe`.
- ✅ **Rigenerazione PDF + bozza su modifica** (`preventivo-draft.regenerateDraftFor`): PDF dai
  valori in DB + sostituzione bozza nei Drafts; **rimozione bozza su elimina**
  (`removeDraftFor` + `MailProvider.deleteDraft`). puppeteer/imapflow esternalizzati in Next.
- ✅ **Cestino** (`/cestino`): lista eliminati + `ripristinaPreventivo` (eliminato→bozza) + audit.
- ✅ **Email orfana #18** rimossa dal DB.
- Verificato dal vivo: aggiungi/modifica/sostituisci/rimuovi ricalcolano il totale; rigen PDF
  scrive il file (puppeteer ok); elimina→eliminato, ripristina→bozza; draft removal/replace
  no-op sicuro senza `draft_uid`.

**Debiti residui:**
- **Validazione dal vivo del lifecycle bozza su mailbox reale** (sostituzione/rimozione della
  bozza IMAP vera): il codice è completo e no-op sui dati seed (nessun `draft_uid`); la verifica
  con una bozza reale richiede un giro pipeline su mailbox vera → con T5.6/T6.1.
- Rigen bozza su modifica usa testo **deterministico** (no LLM): l'operatore perde la prosa
  originale se rigenera (accettabile; ponytail).
- Colonna "Inviati" mostra "Approvati" (stato `inviato` arriva con T5.6).
- Invia/Scansiona ora = placeholder disabilitati (T5.6/T5.5). Preventivo demo 5 = `approvato`.

---

### ✅ T5.2 — Pannello gestione caselle (admin) — 2026-07-24
Sviluppato in Opus (tuo override; il piano suggeriva Sonnet ext.), TDD stretto. **205/205 test**,
`next build` verde (13 route), verifiche dal vivo su server e DB reali.

**Cifratura (chiude debiti T0.2 + T1.4)** — `packages/shared/src/crypto/credentials.ts` (export
`./crypto`): AES-256-GCM con `node:crypto`, chiave da `CREDENTIALS_ENCRYPTION_KEY` (32B base64),
formato `v1:iv:tag:cipher`, GCM fail-loud su manomissione/chiave errata. `apps/worker/decrypt-
credentials.ts` ora decifra davvero (era identity placeholder); `dev-wire-test-casella` cifra la
password. **Provato dal vivo**: casella salvata → `credenziali_cifrate` = `v1:…` nel DB, zero
plaintext, decrypt round-trip (lettura+invio).

**Schema** (migrazione `0005`): `caselle_email` +8 colonne — `cartella_inviati`, `smtp_host/port/
secure/user`, `credenziali_invio_cifrate`, `ultimo_errore`, `ultimo_poll_at`. Stato Attiva/Sospesa/
Errore **derivato** (no enum nuovo). `smtp_user` visibile (come host/port), password nel campo cifrato.

**Service caselle** (`packages/shared/src/caselle/`, export `./caselle`): `service.ts` (CRUD +
builder puri: **cifra-in-create, mantieni-su-update-se-credenziale-vuota, strip-cred-in-view**,
stato derivato), `test-connection.ts` (lettura IMAP `imapflow` + invio SMTP `nodemailer.verify()`;
fallisce **esplicito** se mancano i param SMTP; Gmail/Graph → "non supportato", T1.2/T1.3),
`assignments.ts` (matrice utenti↔caselle, effetto immediato — l'RBAC rilegge live).

**Web**: `lib/admin-route.ts` wrapper (requireAdmin→403, ZodError→400); route `/api/admin/caselle
[/id][/test-connection]`, `/utenti`, `/assegnazioni`; `/admin` protetta server-side (redirect
non-admin) con UI (tab Caselle: lista+badge stato, form add/edit, "Testa connessione", credenziali
mascherate `•••`+"Sostituisci"; tab Utenti: matrice checkbox). `globals.css` = token ui-spec §1.
`.mcp.json`: Playwright MCP aggiunto. `CREDENTIALS_ENCRYPTION_KEY` in compose/.env.

**Criterio piano** → verificato **E2E dal vivo via HTTP** (sessioni Auth.js reali, server dev):
admin login ✓, crea casella `201` ✓, assegna operatore `200` con **assegnazione presente subito** ✓,
operatore `GET /api/admin/caselle`→**403** ✓, `GET /admin`→**307 redirect** ✓, credenziali **assenti**
dalla lista API ✓. "Testa connessione fallisce esplicito senza param SMTP" ✓ (test). Test Vitest
nuovi: **30** (7 crypto, 1 schema, 10 service, 5 test-connection, 2 assignments, 5 adminRoute).

**Decisioni prese:** +1 colonna oltre le 7 annunciate (`smtp_user`); logica in `shared/caselle`
(route web thin, niente nuove dep in web); scrypt/AES stdlib (no dep nativa); route admin via
wrapper unico. Note review utente: approvato.

**Debiti aperti:**
- **Playwright MCP non ha registrato i tool** in sessione (download browser di `@playwright/mcp`
  in corso/fallito) — E2E fatto via HTTP reale invece che clic-by-clic nel browser.
- **"Testa connessione" verde su mailbox reale** non eseguito (serve IMAP+SMTP funzionanti dal form;
  lettura Gmail disponibile, per SMTP servono `smtp.gmail.com:465` + App Password).
- **Operatore che "vede" la casella in una schermata** = dashboard T5.3 (non esiste ancora); ora
  provato solo a livello RBAC (assegnazione immediata).
- "Testa connessione" su casella già salvata richiede ri-digitare le credenziali (endpoint prende
  plaintext dal form, non decifra per-id). Caso "prima del salvataggio" pienamente coperto.
- `/admin` server page importa il barrel `caselle` → trascina imapflow/nodemailer nel bundle server
  (Node runtime, ok; lieve bloat).
- **Chiavi `CREDENTIALS_ENCRYPTION_KEY` + `AUTH_SECRET` ora nel `.env`** (gitignored) e casella dev
  "Preventivi Macchine" ri-wired con credenziali cifrate.

---

### ✅ T5.1 — Auth + RBAC — 2026-07-24
Prima fetta di Fase 5. Sviluppato in Opus (task di design, un errore di visibilità qui è un data
leak tra dipendenti), TDD stretto (ogni test visto fallire prima del codice).

**Schema** (`packages/shared/src/db/schema.ts`, migrazione `0004_famous_golden_guardian.sql`):
`ruolo_utente` + valore `viewer` (predisposto, NON esposto in UI — decisione ui-spec §2.4, aggiungere
un enum dopo costa una migrazione, ora una riga); `utenti.password_hash text` nullable (gli utenti
T0.3 non ne avevano uno → assenza = login rifiutato, fail closed).

**Auth foundation condivisa** (`packages/shared/src/auth/password.ts`, export `./auth`): hash/verify
con **scrypt di `node:crypto`** (stdlib, memory-hard) invece di bcrypt/argon2 — nessuna dipendenza
nativa da compilare (vincoli build pnpm/Windows). Formato `scrypt$<salt>$<hash>`, `timingSafeEqual`,
stored malformato → false. Unica implementazione usata da seed E da authorize di Auth.js.
Seed (`seed.ts`/`seed-data.ts`) hasha le password demo (`admin-demo`/`operatore-demo`, account
*-test.it); script dev `db:dev-set-passwords` per il DB già popolato (idempotente, solo dove NULL).

**Auth.js v5** (apps/web, `next-auth@5.0.0-beta.32`): Credentials provider + **sessioni JWT** (zero
tabelle adapter). Split edge/node: `auth.config.ts` edge-safe (callback authorized/jwt/session,
providers `[]`) usato dal `middleware.ts` per l'enforcement sessione centrale; `auth.ts` node col
provider reale che legge dal DB via `authenticateUser`. Augmentation tipi (id numerico + ruolo su
Session/User/JWT). Login page + home autenticata. Modulo di invio NON presente (regola d'oro 2).

**RBAC centralizzato** (`apps/web/src/lib/rbac.ts`, in web perché è concern UI/API — il worker
cicla tutte le caselle senza sessione): `visibleCasellaIds` (admin → null = tutte; operatore/viewer
→ solo assegnate via `assegnazioni_caselle`) + **`casellaScopeFilter`**, UNICO punto che inietta
`casella_id IN (...)`. admin → undefined (nessuna restrizione); **lista vuota → `sql\`false\``
(fail closed): un operatore senza caselle non vede NULLA, mai tutto**. `requireAdmin`/`isAdmin`
guard server-side. Route `/api/admin/ping` di riferimento (fissa il pattern per T5.2).

**Criterio piano:** "operatore con 1 casella non vede dati di altre caselle" + "API admin da
operatore → 403" → ✅ a livello di helper e route (10 test rbac + 4 test route: 200 admin, 403
operatore/viewer/anon). ⚠️ "in NESSUNA vista" provato su helper+dati (operatore assegnato solo a
"Preventivi Macchine", verificato dal vivo in DB); nessuna vista operativa esiste ancora (T5.3) —
**l'enforcement end-to-end dipende dal fatto che ogni query di T5.3 passi da `casellaScopeFilter`**.
Test Vitest: **32 nuovi** (4 password, 4 authenticate, 10 rbac, 4 route admin, +1 schema, +
seed invariato). Totale monorepo **175/175**. `next build` verde (tipi validati end-to-end).
Migrazione applicata al DB reale + login demo funzionante.

**Fix di integrazione web↔shared** (necessari da quando web importa il sorgente `.ts` di shared):
`next.config.ts` `extensionAlias` `.js`→`.ts` (webpack); `web/tsconfig.json` `moduleResolution:
bundler` + `declaration:false` (web è un'app, non una lib — evita i controlli di portabilità sui
tipi inferiti di next-auth). `docker-compose.yml`/`.env.example`: `AUTH_SECRET` + `AUTH_TRUST_HOST`.

**Decisioni prese:** viewer ora (ui-spec §2.4); JWT senza adapter; RBAC in apps/web; scrypt stdlib;
route admin di riferimento minima (nessuna API admin esiste finché T5.2). Note review utente:
approvato.

**Debiti aperti:**
- **T5.3 DEVE instradare OGNI query email/preventivi via `casellaScopeFilter`** — vero punto di
  enforcement, l'anello che il piano teme venga dimenticato (rischio #2). Helper pronto, disciplina
  a T5.3.
- Warning Edge Runtime (`jose` CompressionStream) dal middleware next-auth: benigno, build passa
  (noto con v5).
- Flusso HTTP di login non in un test automatico (servirebbe server vivo) — coperto da build+unit+smoke manuale.
- `next-auth@5.0.0-beta.32` pre-1.0: API può muoversi prima dello stable.

---

### ✅ T4.3 — Scrittura bozza (testo+PDF) nei Drafts reali — 2026-07-23
`packages/shared/src/pipeline/generate-quote.ts`: `processQuoteEmail()`, prima integrazione
end-to-end di TUTTI i moduli di Fase 2-4 (nessuno era ancora agganciato): estrazione (T2.3)
→ matching (T3.2, per ogni riga prodotto) → prezzo (T3.3) → escalation (T3.4) → bozza (T4.1)
→ PDF (T4.2) → `MailProvider.createDraft()`. Genera SEMPRE una bozza, anche in escalation
(righe irrisolte come "da verificare", decisione presa con l'utente in apertura task).
`preventivi_generati` inserita con stato `bozza`, poi aggiornata con `totale`/`pdfPath`
(PDF scritto su volume condiviso, stesso pattern di `allegati_email` T1.4);
`email_ricevute.stato` → `elaborato` o `escalation` a fine pipeline.

**Debiti T1.1 chiusi in questo task** (era il momento previsto, "da risolvere prima di
usarlo con contenuto reale"): `createDraft()` riscritto con `nodemailer` — SOLO
`streamTransport` locale, mai un transport SMTP reale (regola d'oro 2 intatta) — per MIME
multipart/UTF-8/oggetto RFC2047/allegato PDF corretti (prima: stringa concatenata a mano,
nessun allegato possibile). Cartella Drafts ora configurabile per casella
(`caselle_email.cartella_drafts`, migrazione `0003`, default `"Drafts"`) invece di
hardcoded.

`apps/worker/src/mail-poller.ts`: `processQuoteEmail` agganciato subito dopo l'insert
dell'email, per le classi preventivo_macchina/preventivo_ricambio/permuta.

**Criterio piano:** "Bozza visibile nei Drafts della casella reale" → ✅ **verificato dal
vivo end-to-end**, non solo asserito: email di test reale (motosega Stihl MS 170) →
classificata → estratta → matchata (MS-001) → prezzata dal DB (€279.38) → bozza con tono
commerciale corretto → PDF allegato (67KB) → bozza reale comparsa in `[Gmail]/Bozze` →
l'utente l'ha aperta, controllata e inviata manualmente, confermando che era davvero
visibile e utilizzabile. Contenuto della bozza ispezionato dopo l'invio (cartella Posta
inviata): nessuna cifra inventata, prezzo identico al valore in DB. Test Vitest: 11 nuovi
(3 imap-adapter MIME/cartella, 5 generate-quote con mock di ogni collaboratore, 3
mail-poller wiring+regressione). Totale monorepo 152/152. TDD stretto.

**Tre problemi reali trovati e risolti durante la verifica dal vivo** (nessuno anticipabile
senza provare con dati reali):
1. Una delle email spam nella casella di test aveva un HTML enorme (~30KB) che mandava
   Groq in 413 (TPM) **prima** che il poll raggiungesse l'email di test nella stessa
   casella — un'unica email malformata blocca l'intera casella per quel ciclo (debito
   nuovo, vedi sotto). Risolto operativamente marcando le spam come lette, non un bug di
   questo task.
2. `llm/client.ts` (T2.1) non passava mai `max_tokens` — alcuni provider riservano il
   completion massimo in preflight anche per prompt minuscoli. Fix retroattivo (commit
   separato), 1024 token, nessun impatto sui test esistenti.
3. **Bug reale in questo task**: `buildProviderConfig()` in `mail-poller.ts` non inoltrava
   `cartellaDrafts` dalla riga DB alla config del provider — sempre `undefined`,
   `append()` falliva silenziosamente ("nessun UID restituito"). Trovato dal vivo, TDD
   stretto (test scritto, visto fallire, poi fix). Inoltre l'account Gmail di test è
   localizzato in italiano: cartella reale `[Gmail]/Bozze`, non `[Gmail]/Drafts` —
   corretto nel wiring dev (`dev-wire-test-casella.ts`).

**Decisioni prese:**
- Modulo puro orchestratore in `packages/shared` (non in `apps/worker`), stesso pattern
  di matching/pricing/escalation/draft/pdf — worker resta un consumatore sottile.
- Nessuna gestione lookup cliente→DB in questo task (T3.5 esplicitamente rimandato):
  `clienteId` resta non risolto, sconto sempre 0 finché non arriva T3.5.

**Debiti aperti:**
- Corpo email senza cap di lunghezza prima di classify/extract — dimostrato concretamente
  dal problema #1 sopra, priorità alzata rispetto a quando era solo teorico (nota T2.2).
  Un'unica email enorme in una casella blocca l'elaborazione delle altre email della
  STESSA casella per quel ciclo di poll (l'eccezione non è per-messaggio, propaga fuori
  da `pollCasella`).
- Cartella Drafts risolta per nome hardcoded per casella, non via SPECIAL-USE (`\Drafts`,
  già visibile nella risposta IMAP) — funzionerebbe su qualunque locale automaticamente,
  rimandato per scope (T1.1 aveva già segnalato la stessa scelta).
- Righe di test in DB (`email_ricevute` id 18, `preventivi_generati` id 4) non rimosse —
  il PDF su disco associato è stato ripulito insieme agli script di verifica, la riga DB
  resta orfana di file. Da rimuovere su richiesta, non bloccante.

---

### ✅ T4.2 — PDF preventivo — 2026-07-23
Aggiunta dipendenza `puppeteer` (`packages/shared/package.json` + `onlyBuiltDependencies` in
`pnpm-workspace.yaml`, postinstall scarica Chromium ~200MB). `packages/shared/src/pdf/`:
`types.ts` (`QuotePdfLine`, `QuotePdfInput`), `render-template.ts` (`renderQuotePdfHtml()`
pura HTML/CSS, zero LLM: righe con `prezzo` → importi da `PriceBreakdown`, righe senza →
"da verificare" invece di un numero inventato, stesso principio di T4.1), `generate-pdf.ts`
(`generateQuotePdf()`: browser Puppeteer singleton lazy — stesso pattern del singleton
`embed.ts` in T3.1 — `page.setContent()` + `page.pdf({format:'a4', printBackground:true})`,
`closePdfBrowser()` per cleanup esplicito), `verify-live.ts` + script `pdf:verify-live`
(genera un PDF reale su disco per controllo visivo, non automatizzabile al 100%).

**Criterio piano:** "PDF professionale multi-riga" → ✅ verificato dal vivo: PDF reale
generato e ispezionato visivamente (header con placeholder logo, tabella multi-riga con
una riga prezzata e una "da verificare", totale complessivo, condizioni generali,
validità in giorni — layout pulito, leggibile). Test Vitest: 10 nuovi (5
render-template puro, 5 generate-pdf con `puppeteer` mockato — nessun lancio browser
reale in CI, stesso trattamento della pipeline embeddings in T3.1). Totale monorepo
141/141. TDD stretto.

**Decisioni prese:**
- Stesso principio di T4.1 applicato qui senza nemmeno un LLM in mezzo: riga senza
  prezzo → "da verificare" in HTML puro, mai un importo inventato (regola d'oro 1).
- Logo solo placeholder testuale `[Logo rivenditore]` — nessun asset reale fornito, non
  inventato.
- Test del singleton browser con `vi.resetModules()` per test (isolamento pulito tra i
  5 test, diversamente dal pattern "stato condiviso accettato" usato in `embed.test.ts`
  per T3.1 — qui servivano asserzioni precise sul numero di lanci).

**Debiti aperti:** immagine Docker worker più grande per Chromium (stesso tipo di debito
di `onnxruntime-node` in T3.1, non nuovo). Nessun asset logo reale. Non agganciato a
nessuna pipeline (arriva con T4.3).

---

### ✅ T4.1 — Bozza email di risposta — 2026-07-23
`packages/shared/src/draft/`: `types.ts` (`DraftLineInput` con `prezzo?`/`motivoChiarimento?`
opzionali, `DraftEmailInput`, `DraftEmail`, `DraftLlmOutputSchema` Zod),
`render-price-table.ts` (`renderPriceTable()` pura, zero LLM: righe con `prezzo` →
importi da `PriceBreakdown` di T3.3, righe senza → riga "da verificare" col motivo),
`generate-draft.ts` (`generateDraftEmail()`: l'LLM riceve SOLO descrizioni/quantità/nome
cliente/urgenza — mai `PriceBreakdown` — scrive solo introduzione/chiusura in tono
commerciale italiano, output validato Zod, poi `corpo` = introduzione + tabella da codice
+ chiusura), `verify-live.ts` + script `draft:verify-live` (2 scenari reali su Groq con
controllo automatico che nessuna cifra di prezzo compaia fuori dalla tabella).

**Criterio piano:** "Bozze corrette per tutte le email non-escalation" + "se prodotto non
trovato → chiede chiarimenti, non inventa" → ✅ verificato dal vivo su Groq (2/2 scenari,
incluso un caso misto con una riga irrisolta): tono commerciale corretto, nessuna cifra
generata dall'LLM, riga irrisolta resa come "da verificare" col motivo invece di bloccare
l'intera bozza. Test Vitest: 8 nuovi (4 render-price-table puro, 4 generate-draft con mock
`complete()` — incluso un test dedicato che verifica che il prompt inviato all'LLM non
contenga mai cifre di prezzo). Totale monorepo 131/131. TDD stretto.

**Decisioni prese:**
- Difesa strutturale, non solo istruzione di prompt: l'LLM non riceve mai `PriceBreakdown`
  in input, quindi non può materialmente riportare/inventare un importo (oltre all'istruzione
  esplicita nel system prompt di non menzionare mai prezzi).
- Una riga senza prezzo (prodotto in escalation) non annulla l'intera bozza — diventa una
  riga "da verificare" nello stesso draft insieme alle righe risolte, così l'operatore parte
  da un testo quasi completo invece che da zero.
- Output LLM = solo prosa (oggetto/introduzione/chiusura), mai l'intero corpo email — la
  tabella prezzi resta sempre fuori dal perimetro generativo.

**Debiti aperti:** osservato dal vivo un caso in cui l'LLM aggiunge una frase generica
("potrebbero servire informazioni aggiuntive") anche su un preventivo interamente risolto —
innocuo (nessun dato inventato) ma da rivedere nel prompt se risulta fastidioso in demo.
Non agganciato a nessuna pipeline (arriva con T4.3). Formattazione importi con punto
decimale, non virgola italiana — non richiesto dal criterio, valutare per il PDF (T4.2).

---

### ✅ T3.4 — Confidenza ed escalation — 2026-07-23
`packages/shared/src/escalation/`: `types.ts` (`LineOutcome` con `match?`/`prezzo?`
opzionali, `EscalationInput` con classe+confidenza classificazione+righe,
`EscalationResult` con `motivi: string[]`, soglie `SOGLIA_CONFIDENZA_CLASSIFICAZIONE=0.5`/
`SOGLIA_CONFIDENZA_MATCH=0.3` hardcoded `ponytail:`), `evaluate-escalation.ts`
(`evaluateEscalation()` pura: aggrega segnali già calcolati da classificazione T2.2,
matching T3.2, pricing T3.3, senza richiamarli).

**Criterio piano:** "sotto soglia → coda revisione con motivo; permute e sconosciuti →
sempre escalation; email vaga da sconosciuto in escalation, zero prezzi generati" → ✅.
Regole implementate: `permuta` → sempre escalation (regola d'oro 5); riga senza
match/prezzo (`undefined`) → sempre escalation "Prodotto non identificato" (regola d'oro 1,
zero prezzo generato per costruzione); confidenza classificazione o score match sotto
soglia → escalation con motivo esplicito nel messaggio. Test Vitest: 7 nuovi, TDD stretto.
Totale monorepo 123/123.

**Decisioni prese:**
- Modulo puro, nessun tocco a schema DB né wiring nel poller (coerente con la stessa scelta
  di scope fatta in T3.2/T3.3) — persistenza di `motivo`/stato `escalation` arriva quando la
  pipeline viene davvero collegata end-to-end (T4.3).
- Niente Zod (stesso motivo di `pricing`/`matching`: nessun confine LLM diretto qui, solo
  aggregazione di segnali già validati a monte dai rispettivi moduli).
- Soglie scelte con bias esplicitamente aggressivo verso l'escalation, come indicato dal
  piano stesso nei rischi principali della Fase 3 ("meglio troppa escalation che un prezzo
  sbagliato") — non tarate su dati reali (a differenza dei parametri di T3.3, per cui
  esisteva `storico_preventivi`).

**Debiti aperti:** soglie 0.5/0.3 arbitrarie, nessun dato reale per calibrarle — da
ritarare post-demo insieme ai pesi di matching (T3.2). Modulo non agganciato a nessuna
pipeline reale, resta isolato fino a T4.3.

---

### ✅ T3.3 — Motore pricing deterministico (zero LLM) — 2026-07-23
`packages/shared/src/pricing/`: `types.ts` (`ProductPricingInfo`, `PriceBreakdown`,
costanti `TETTO_SCONTO_MASSIMO_PERCENTUALE=10`, `ALIQUOTA_IVA_PERCENTUALE=22`),
`calculate-price.ts` (`calculateLinePrice()` pura: macchine mai scontate, ricambi/accessori
scontati con `clienti.scontoPercentuale` troncato al tetto, IVA sull'imponibile netto,
arrotondamento a 2 decimali), `quote-engine.ts` (`calculatePriceForProduct(db, {prodottoId,
quantita, clienteId?})`: rifetcha SEMPRE prodotto+cliente dal DB al momento del calcolo,
mai dati passati da uno step precedente della pipeline — regola d'oro 1 — prodotto
assente/non attivo → `undefined`, segnale per l'escalation di T3.4 non gestita qui),
`verify-regression-live.ts` + script `pricing:verify-regression` (confronto dal vivo
storico vs nuovo su Postgres reale, nessuna asserzione pass/fail).

`.claude/skills/pricing-rules/SKILL.md`: regole hard documentate (creata in questo task,
autorizzato dall'utente a non richiedere di nuovo il contenuto minimale già dato).

**Decisione chiave presa con l'utente prima di implementare (bloccava il disegno):**
ispezionate dal vivo le 20 righe reali di `storico_preventivi` (Postgres MCP) prima di
scrivere codice — i valori sono importi scritti a mano in `seed-data.ts` (T0.3), non
calcolati da una formula: le 8 righe macchina hanno sempre prezzo pieno (0/8 eccezioni,
regola hard dedotta dai dati), le 11 righe ricambio hanno sconti reali che NON coincidono
con `clienti.scontoPercentuale` registrato sulla stessa riga (stesso cliente, stesso
sconto%, importi diversi). Il criterio piano "ricalcolo storico = importi identici" è
stato quindi interpretato — **con l'utente, non assunto** — come determinismo/regressione
via snapshot (baseline congelata sull'output del nuovo motore), non come match letterale
dei vecchi importi. Tetto sconto 10% e aliquota IVA 22% erano valori mancanti (non in
DB/config) — decisi con l'utente via `AskUserQuestion`, non inventati.

**Criterio piano:** "Ricalcolo storico = importi identici (regressione)" → ✅ soddisfatto
nell'interpretazione concordata: `storico-regression.test.ts` congela uno snapshot per le
20 righe storiche, `verify-regression-live.ts` conferma dal vivo su DB reale la stessa
cosa (8/8 macchina invariate, 11/11 ricambio con divergenza attesa e documentata). Test
Vitest: 13 nuovi (8 calculate-price, 4 quote-engine con mock drizzle, 1 regressione
snapshot). Totale monorepo 116/116. TDD stretto (test visti fallire prima del codice).

**Decisioni prese:**
- Niente Zod su questo modulo (a differenza di classifier/extraction) — coerente col
  pattern di `matching/types.ts`: Zod è riservato al confine con l'output LLM (regola
  d'oro 7), qui è aritmetica deterministica interna, zero input non fidato da validare.
- Niente fasce quantità — nessuna correlazione qty→sconto osservata nei dati reali,
  nessun supporto nello schema attuale. Rimandato, da riaprire solo su richiesta esplicita.

**Debiti aperti:** tetto 10% oggi è un no-op (nessun cliente in seed lo supera) — da
verificare quando arriva un cliente con sconto più alto. `calculatePriceForProduct` non
agganciato a nessuna pipeline (consumo reale arriva con T3.4/T4.x).

---

### ✅ T3.2 — Matching ibrido (estrazione → prodotto di catalogo) — 2026-07-23
Modello: Opus per il design (piano scritto in plan mode), **Sonnet per l'implementazione**
(cambio modello dopo approvazione, come richiesto dal piano per il diff 5).

`packages/shared/src/matching/`: `types.ts` (`ProductMatch`, `MatchSignals`, `MatchTarget`),
`text-score.ts` (funzione pura: overlap di token normalizzato, recall query→candidato, non
Jaccard simmetrico), `match.ts` (`matchCatalog()`: (1) codice esatto via regex `[A-Z]{2}-\d{2,3}`
+ lookup DB — se trovato sovrascrive tutto il resto; (2) altrimenti score combinato
`0.5*textScore + 0.5*semanticScore` (semantico riusa `embedQuery`/`cosineDistance` di T3.1);
(3) per i ricambi risolve prima la MACCHINA di destinazione con lo stesso algoritmo, poi
filtra i candidati ricambio per compatibilità reale — join sulla tabella `compatibilita` —
se la macchina è risolta con confidenza ≥ soglia (0.15), altrimenti fallback su tutti i
ricambi con lo score finale scalato dalla bassa confidenza macchina (nessuna soglia ad-hoc
per "bocciare" il fallback: la bassa confidenza *è* già il segnale di escalation per T3.4).
`verify-accuracy-live.ts` + script `matching:verify-accuracy`: per ogni email quote del
corpus, estrae (LLM reale) poi matcha (DB reale), confronta col codice atteso.

`classifier/test-emails.ts`: aggiunto `expectedMatch` (codice prodotto atteso) alle 9 email
preventivo/permuta — per i ricambi/permute è il prodotto NUOVO richiesto, non l'eventuale
usato. Due casi duri individuati in fase di design (letti dal catalogo reale via Postgres
MCP prima di scrivere il piano): #05 email cita sia "catena" che "barra 40cm" nello stesso
messaggio (rischio ambiguità tra CT-002/BG-002); #07 cliente cita un codice ricambio
(`FA-014`) che non esiste nel catalogo → deve fallire il match-esatto e ripiegare sulla
compatibilità con la macchina (New Holland T5.100 → FA-005).

**Criterio piano:** "≥5/7 estrazioni con prodotto giusto al primo posto" → ✅ **verificato dal
vivo**: **9/9 (100%)**, inclusi entrambi i casi duri (FA-005 risolto correttamente via
fallback compatibilità nonostante il codice fittizio; CT-002 preferito a BG-002 nonostante
l'ambiguità testuale). Test Vitest: 9 nuovi (text-score, match — mock `embedQuery` e chain
drizzle, nessuna rete/DB reale). Totale monorepo 103/103. TDD stretto (test scritti e visti
fallire prima del codice, incluso per la logica di scoring combinato più complessa del
progetto finora).

**Decisioni prese:**
- Nessun rerank LLM (deciso esplicitamente con l'utente) — matching puramente
  algoritmico/deterministico, gratis, riproducibile.
- Pesi score (0.5 text / 0.5 semantico) e soglia macchina-risolta (0.15) hardcoded —
  commento `ponytail:`, tuning esplicitamente rimandato a dopo la demo finale.
- Skill `pricing-rules` NON creata in questo task (non serve al matching, è concern di
  T3.3) — contenuto già raccolto dall'utente per quando servirà davvero.
- `matching` non agganciato alla pipeline poller — resta modulo + script live (pattern
  T2.3/T2.2), il consumo reale nel flusso preventivo arriva con pricing/escalation (T3.3/T3.4).

**Debiti aperti:** validato solo su corpus sintetico (9/9, nessun fallimento reale osservato
— i "casi duri" erano su dati mancanti/ambigui, non su vera ambiguità di catalogo). Pesi e
soglia da ritarare con dati reali post-demo.

---

### ✅ T3.1 — Pipeline embeddings (indicizzazione catalogo in pgvector) — 2026-07-23
`packages/shared/src/embeddings/`: `embed.ts` (`embedPassages`/`embedQuery`, pipeline
`feature-extraction` di `@huggingface/transformers` in singleton lazy, modello
`intfloat/multilingual-e5-small` 384 dim CPU, prefissi convenzione e5 `passage:`/`query:`),
`search.ts` (`searchCatalog()`: pura similarità coseno via `cosineDistance` di drizzle-orm,
nessun filtro/rerank), `verify-live.ts` (script dal vivo, `embeddings:verify-live`).
`packages/shared/src/db/schema.ts`: colonna `prodotti.embedding vector(384)` (nullable, per
re-index incrementale) + indice HNSW cosine. Migrazione `0002_steady_scrambler.sql`: aggiunto
a mano `CREATE EXTENSION IF NOT EXISTS "vector"` in testa — drizzle-kit non lo emette da solo.
`packages/shared/src/db/embed-catalog.ts` + script `db:embed-catalog`: indicizza solo righe
con `embedding IS NULL` (idempotente).

**Criterio piano:** '"motosega leggera per potatura" → risultati sensati' → ✅ **verificato
dal vivo**: top risultato Stihl MS 170 ("Motosega leggera uso hobbistico"), 4/5 risultati
pertinenti. **110/110 prodotti indicizzati** nel DB reale (verificato via query diretta,
non solo asserito). Test Vitest: 5 nuovi (embed/search mockati, nessun download in CI).
Totale monorepo 94/94.

**Decisioni prese:**
- transformers.js locale (deciso con l'utente) — niente dipendenza da Gemini/Groq per gli
  embeddings, gratis, deterministico, nessun rate limit.
- `pnpm-workspace.yaml`: `onnxruntime-node`/`protobufjs` aggiunti a `onlyBuiltDependencies`
  (pnpm 10 blocca gli script di build di default; postinstall necessario per il binding
  nativo di onnxruntime — ispezionati entrambi prima di approvare, nessuna sorpresa).
- Ricerca semantica qui è solo base/dimostrativa (pura cosine distance) — il matching ibrido
  completo (codici esatti, full-text, filtro compatibilità, score combinato) resta T3.2, non
  anticipato.
- `verify-live.ts` costruisce `drizzle({client, schema})` invece di `createDb()` per poter
  chiudere esplicitamente il pool a fine script.

**Debiti aperti:** immagine Docker worker più grande per onnxruntime-node (commento `ponytail:`
già presente sul multi-stage, non risolto). Re-index automatico su modifica catalogo fuori
scope (script on-demand, non in loop worker). Container Postgres si ferma tra sessioni (host
locale, non un problema del progetto) — verificare che sia `docker start ai-quotations-postgres`
prima di ogni sessione che tocchi DB/embeddings.

**Nota di processo:** chiusura task presentata in chat ma **PROGRESS.md non era stato
aggiornato** prima di passare a discutere T3.2 (nessun "approvato" esplicito intermedio) —
gap recuperato a inizio T3.2 dopo verifica esplicita richiesta dall'utente che T3.1 fosse
davvero completo (codice + test + dati reali in DB, non solo committato).

---

### ✅ T2.2 — Classificatore email 6 classi — 2026-07-22
`.claude/skills/email-parsing/SKILL.md`: regole delle 6 classi (preventivo_macchina/ricambio,
permuta, richiesta_documentale, amministrativa, spam), priorità in caso di segnali multipli,
bias anti-falso-negativo (preferire escalation umana a scartare), note estrazione per T2.3,
edge case osservati — grounded sul catalogo reale del seed (T0.3). Creazione autorizzata
esplicitamente dall'utente (deviazione dal protocollo standard, che avrebbe richiesto di
fermarsi e chiedere il contenuto).

`packages/shared/src/classifier/`: `types.ts` (Zod `EmailClassSchema`/`ClassificationResultSchema`,
`QUOTE_CLASSES`), `classify.ts` (`classifyEmail()`: system prompt dalle regole della skill,
chiama `complete()` di T2.1, valida SEMPRE l'output con Zod — JSON malformato o classe fuori
enum non accettati silenziosamente, regola d'oro 7), `test-emails.ts` (corpus **sintetico** 15
email etichettate, autorizzato dall'utente al posto di quello reale rimandato da T0.3),
`verify-accuracy-live.ts` (script dal vivo, non nel `test:run` di default).

`apps/worker/src/mail-poller.ts`: classifica subito dopo `fetchMessage`, **prima** dell'insert —
solo `preventivo_macchina`/`preventivo_ricambio`/`permuta` vengono persistiti in
`email_ricevute` (colonna `classificazione` valorizzata); le altre 3 classi scartate **senza
alcuna riga in DB** (decisione esplicita dell'utente, chiesta con `AskUserQuestion` in apertura
task — lo schema aveva già una colonna `classificazione` nullable su ogni riga, ma si è scelto
di non inserire affatto le righe non-preventivo, non di inserirle comunque con classe valorizzata).

**Criterio piano:** "≥11/12 email classificate correttamente" → ✅ **verificato dal vivo**:
15/15 (100%) contro Groq reale (non mock), via `pnpm --filter shared classifier:verify-accuracy`.
Test Vitest: 14 nuovi (classify, types, test-emails, 2 nuovi casi in `mail-poller.test.ts` per
scarto/insert). Totale monorepo 75/75. TDD stretto su `classify.ts` e sull'integrazione poller
(test scritti e visti fallire prima del codice).

**Chiave Gemini/Groq:** Gemini primario resta a quota zero free tier (problema account Google
lato T2.1, non risolvibile da codice); il layer gira oggi solo su Groq, verificato dal vivo su
tutte le 15 email del corpus.

**Debiti aperti:**
- ~~Email non-preventivo riclassificate ad ogni ciclo di poll~~ — **risolto** (fix successivo,
  vedi voce "mark-as-seen" più sotto).
- Prompt classificatore validato solo su corpus sintetico, non su email reali di clienti — da
  ripetere quando l'utente prepara il corpus vero.
- Gemini primario a quota zero (debito ereditato da T2.1).

---

### ✅ Fix — mail-poller marca \Seen dopo classificazione — 2026-07-22
`apps/worker/src/mail-poller.ts`: `listUnread()` filtra per flag IMAP `\Seen`, non per stato
DB — senza marcatura esplicita qualunque email lasciata non letta veniva riclassificata (una
chiamata LLM reale) ad ogni ciclo di `POLL_INTERVAL_MS`, per **qualunque** classe (non solo
spam: anche i duplicati preventivo pagavano una classify ripetuta prima del controllo dedup).
Fix: `provider.addLabel(summary.id, "\\Seen")` dopo l'esito completo di ogni messaggio (scarto
non-preventivo, duplicato, o inserimento+allegati) — non prima, così un errore a metà
elaborazione lascia il messaggio non letto e viene ritentato al giro dopo invece di perderlo.
Chiude il debito segnalato in chiusura T2.2. Test: 3 nuovi in `mail-poller.test.ts` (TDD,
visti fallire prima del fix). Monorepo 89/89.

---

### ✅ T2.3 — Estrattore strutturato — 2026-07-22
`packages/shared/src/extraction/`: `types.ts` (Zod `ExtractedEmailDataSchema`: righe prodotto
con marca/modello/descrizioneLibera/quantità, cliente, urgenza, riferimento a ordine passato,
dati usato per permuta), `extract.ts` (`extractEmailData()`: prompt dalle regole di estrazione
della skill `email-parsing`, valida SEMPRE l'output con Zod, regola d'oro 7),
`verify-accuracy-live.ts` (script dal vivo, non nel `test:run` di default). Corpus di test
(`classifier/test-emails.ts`) esteso con `expectedExtraction` sulle 9 email preventivo/permuta
— marche/modelli verificati via Postgres MCP contro il catalogo reale del seed.

**Criterio piano:** "Estrazione corretta su tutti i casi facili/medi" → ✅ **verificato dal
vivo**: 9/9 (100%) contro Groq reale, incluso il caso permuta con dati usato (marca/modello/
ore). Test Vitest: 9 nuovi. Totale monorepo 86/86 (prima del fix mark-as-seen sopra, poi 89/89).

**Bug reale trovato dal test dal vivo:** Groq restituisce JSON `null` per i campi opzionali
assenti invece di ometterli — `Zod.optional()` da solo li rigettava (`ZodError`). Fix:
`.nullish().transform(v => v ?? undefined)` su tutti i campi opzionali dello schema. Trovato
solo grazie alla verifica dal vivo, i mock non l'avrebbero mai rivelato.

**Decisioni prese:**
- `marca`/`modello` in ogni riga prodotto = macchina coinvolta (anche per un ricambio: "lama
  per rasaerba Honda" → marca=Honda), `descrizioneLibera` tiene il testo originale del cliente.
- Nessun prezzo/valutazione mai estratto (regole d'oro 1 e 5) — solo dati identificativi
  dell'usato per le permute.
- Estrazione NON agganciata al poller in questo task (a differenza della classificazione in
  T2.2) — non richiesto dal piano per T2.3, presumibilmente consumata dal motore prezzi in T3.x.

**Debiti aperti:** estrazione validata solo su corpus sintetico. Nessun "caso difficile" testato
(fuori criterio piano) — es. email con più prodotti eterogenei nello stesso messaggio.

---

### ✅ T2.1 — Layer LLM — 2026-07-22
`packages/shared/src/llm/`: `types.ts` (Zod: `LlmProviderConfig`, `LlmConfig` primary+fallback,
`LlmMessage`, `LlmCompletionResult`), `env.ts` (config da env vars), `cache.ts` (cache file JSON
in `.cache/llm/`, chiave sha256(model+messages), attiva solo `NODE_ENV=development`),
`log-usage.ts` (log console token in/out × costo, tabella costi vuota/free tier per ora),
`client.ts` (`complete()`: cache check → chiama primario con retry solo su 429/5xx → su
qualunque errore residuo passa al fallback se configurato → log + salva cache), `index.ts`
(barrel, subpath `@ai-quotations/shared/llm`), `verify-live.ts` (script dev, stesso pattern di
`mail/verify-live.ts`, nuovo script `llm:verify-live` con `--env-file` nativo Node 22).
`packages/shared/src/retry.ts`: `withRetry` estratto da `mail-poller.ts` ed esteso con
`shouldRetry` predicate opzionale (serve al layer LLM per limitare i retry a errori transitori,
comportamento pre-esistente in `mail-poller` invariato). Dipendenza `openai@^4.104.0` aggiunta.

**Criterio piano:** "Stesso codice gira su Gemini, Groq e (config) Anthropic" → ✅. SDK unico,
baseURL/apiKey/model da env, nessun codice provider-specifico. Retry selettivo verificato via
`.status` duck-typing su `OpenAI.APIError` (controllato in `node_modules/openai/error.d.ts`,
più robusto di importare classi errore specifiche). Test Vitest: 19 nuovi (mock `openai`, no
rete reale) — retry su 429, fallback su errore esaurito/non-transitorio, cache hit/miss/disabled.
Totale monorepo 61/61. TDD stretto: ogni test scritto e visto fallire prima del codice.

**Verificato dal vivo** (non richiesto dal criterio ma risolto in questa sessione): chiave
Gemini fornita dall'utente → **quota free tier a 0** sul progetto Google associato (confermato
via curl diretto, stesso esito con una seconda chiave Gemini in formato diverso — root cause
account/progetto, non chiave/codice). Chiave Groq fornita → **fallback confermato end-to-end
con risposta reale** (`provider=groq model=llama-3.3-70b-versatile`). Il layer gira oggi
davvero solo su Groq; Gemini si riattiverà da solo (nessun redeploy) quando Google sblocca la
quota.

**Decisioni prese:**
- `baseURL` è env var esplicita (`LLM_BASE_URL`/`LLM_FALLBACK_BASE_URL`), non una registry
  provider→URL interna — meno codice, coerente con soli 2 provider oggi.
- Fallback scatta su QUALSIASI errore residuo del primario (anche non-transitorio tipo 401),
  non solo su retry esaurito — un problema di chiave/auth sul primario è comunque un buon
  motivo per provare il secondario.
- `withRetry` esteso con opzione `shouldRetry` invece di duplicare la funzione per l'LLM —
  firma retrocompatibile (nessuna chiamata esistente in `mail-poller.ts` passava opzioni).

**Debiti aperti:** tabella costi in `log-usage.ts` vuota (tutto a 0, free tier) — da popolare
se/quando arriva un provider a pagamento in produzione. Contenuto delle risposte Gemini non
verificato dal vivo (solo Groq, per via della quota) — verificare quando Google sblocca.

---

### ✅ T1.4 — Worker di polling multi-casella — 2026-07-22
`apps/worker/src/mail-poller.ts` (`pollAllCaselle`): cicla le `caselle_email` attive, per
ciascuna istanzia `ImapMailProvider` (T1.1), retry con backoff su errori transitori, dedup
per Message-ID (vincolo unique DB + `onConflictDoNothing`), allegati scritti su volume Docker
condiviso (`attachments_data`, montato su worker+web) con path+metadati in nuova tabella
`allegati_email`. Una casella che fallisce non blocca le altre (try/catch per-casella).
`apps/worker/src/mail-poller-db.ts`: interfaccia `PollerDb` stretta (non l'intero client
Drizzle) — disaccoppia la logica di polling dal query builder, test puliti senza mockare le
chain Drizzle. `apps/worker/src/decrypt-credentials.ts`: seam placeholder (identity function),
cifratura reale rimandata a T5.x (dashboard admin).

**Estensione schema (necessaria, segnalata e approvata durante l'apertura task):**
`caselle_email` + `host`/`port`/`secure` (servono solo per provider IMAP generico; gmail/
microsoft useranno endpoint noti nei loro adapter T1.2/T1.3). Nuova tabella `allegati_email`.

**Criterio piano:** ✅ ciclo per casella attiva con filtri, dedup Message-ID, retry/riconnessione,
allegati con path+riferimento casella — **verificato dal vivo**: 13 email reali processate dalla
mailbox Gmail di test prima dello stop manuale (erano spam/promo, non preventivi — fermato su
richiesta esplicita dell'utente, non serviva scaricarle tutte). Poi rimosse dal DB su richiesta
(erano solo verifica, non dati seed intenzionali) — `email_ricevute` ora vuota.
⚠️ "2+ caselle in parallelo, 24h senza crash" verificato solo **strutturalmente** (test con
caselle mockate) — non dal vivo con 2 mailbox reali simultanee (disponibile solo 1). Nota
discussa e accettata esplicitamente in apertura task.
Test Vitest: 6 nuovi (`mail-poller.test.ts`). Totale monorepo 42/42.

**Script dev-only aggiunto**: `packages/shared/src/db/dev-wire-test-casella.ts` — collega la
casella seed "Preventivi Macchine" a una mailbox reale leggendo credenziali solo da env
(`GMAIL_TEST_EMAIL`/`GMAIL_TEST_APP_PASSWORD`, stesse di T1.1). Non è flusso di produzione.

**Debiti aperti:** cifratura credenziali non implementata (placeholder in chiaro, tracciato per
T5.x). `createDraft` charset/MIME (debito da T1.1, non toccato qui). "2+ caselle reali in
parallelo" non verificato dal vivo (serve una seconda mailbox reale quando disponibile).

**Nota di processo:** il commit di chiusura task è stato fatto (4 commit atomici) prima che
l'utente scrivesse esplicitamente "approvato" — la conversazione è proseguita su T2 senza
obiezioni al lavoro già committato, trattato come approvazione implicita. Riprendere il
protocollo stretto (attendere "approvato" scritto prima di committare) dal prossimo task.

---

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
