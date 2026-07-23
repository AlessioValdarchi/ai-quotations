---
name: pricing-rules
description: Regole del motore di pricing deterministico (T3.3) — sconto cliente, tetto massimo, IVA, macchine vs ricambi. Usare quando si tocca packages/shared/src/pricing/.
---

# Pricing rules

Motore **deterministico, zero LLM** (regola d'oro 1: il prezzo viene sempre dal DB). Vive in
`packages/shared/src/pricing/`.

## Regole hard

1. **Macchine (`tipo = "macchina"`) non hanno mai sconto cliente.** Prezzo sempre =
   `prodotti.prezzoListino`, a prescindere da `clienti.scontoPercentuale`. Confermato dai dati
   reali di `storico_preventivi` (seed T0.3): 8/8 righe macchina a prezzo pieno, nessuna
   eccezione — margini sulle macchine nuove si negoziano caso per caso dal commerciale, non
   via sconto automatico.
2. **Ricambi/accessori** ricevono lo sconto del cliente (`clienti.scontoPercentuale`),
   **troncato al tetto massimo 10%** (`TETTO_SCONTO_MASSIMO_PERCENTUALE`). Nessun cliente in
   seed supera oggi il 10%, quindi il tetto è un no-op ora ma blocca override futuri più alti.
3. **IVA 22%** (`ALIQUOTA_IVA_PERCENTUALE`) sull'imponibile netto (dopo sconto). `prezzoListino`
   in DB è sempre IVA esclusa.
4. **Niente fasce quantità.** Il catalogo/dati attuali non le supportano (nessuna
   correlazione qty→sconto osservata in `storico_preventivi`) — introdurle richiede prima una
   decisione esplicita con l'utente su soglie/percentuali.
5. Cliente sconosciuto (nessun `clienteId`) → sconto 0, mai inventato.

## Nota su `storico_preventivi` (importante se tocchi la regressione)

Le righe di `storico_preventivi` (seed T0.3, `seed-data.ts`) sono importi scritti a mano,
**non calcolati da una formula** — verificato dal vivo su Postgres: gli sconti reali storici
sui ricambi non coincidono con `clienti.scontoPercentuale` (stesso cliente, stesso sconto %,
importi storici diversi riga per riga). Il test di regressione
(`storico-regression.test.ts`) usa queste righe come **input** (prodotto/quantità/cliente) e
congela l'OUTPUT del motore come baseline (snapshot) — non pretende di eguagliare i vecchi
importi. `verify-regression-live.ts` mostra la stessa cosa dal vivo, per visibilità, senza
asserzioni pass/fail sugli importi storici.

## Cosa NON fa questo motore

- Non decide l'escalation (T3.4) — prodotto non trovato/non attivo → ritorna semplicemente
  `undefined`, il chiamante decide cosa farne.
- Non conosce lo storico cliente "quello dell'altra volta" (T3.5).
- Non valuta l'usato/permute (regola d'oro 5, sempre umano).
