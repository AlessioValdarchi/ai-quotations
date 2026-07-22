---
name: email-parsing
description: Regole di classificazione (6 classi) ed estrazione dati per le email in arrivo al rivenditore di macchine agricole. Usare in T2.2 (classificatore) e T2.3 (estrattore).
---

# Email parsing — rivenditore macchine agricole

Contesto: piccolo/medio rivenditore Italia, vende trattori e macchine da giardinaggio
professionale (marche: Same, Deutz-Fahr, New Holland, Kubota, Landini, John Deere, Stihl,
Husqvarna, Oleo-Mac, Efco, Echo, Honda) + ricambi (catene, barre, candele, filtri aria/olio/
gasolio, lame, testine a filo, cinghie, batterie, kit taglienti). Clienti scrivono in italiano,
spesso informale, a volte senza codice prodotto (solo marca/modello a memoria o "la solita
lama per il rasaerba"). Vedi `packages/shared/src/db/seed-data.ts` per il catalogo reale.

## Le 6 classi

1. **preventivo_macchina** — richiesta di prezzo/disponibilità per una macchina intera
   (trattore, motosega, decespugliatore, rasaerba). Segnali: marca+modello, "quanto costa",
   "avete disponibilità", "mi fate un preventivo per...".
2. **preventivo_ricambio** — richiesta di prezzo/disponibilità per un ricambio. Segnali:
   marca+modello della macchina + il pezzo ("lama per rasaerba Honda HRX", "catena per la
   motosega Stihl 250"), oppure solo codice ricambio se il cliente lo conosce.
3. **permuta** — cliente propone di consegnare un usato in cambio di sconto sul nuovo.
   Segnali: "vorrei permutare", "ho un trattore usato da dare indietro", "quanto mi date per
   il mio...". Prevale su preventivo_macchina se sono presenti entrambi i segnali (la permuta
   è il motivo dominante del contatto).
4. **richiesta_documentale** — richiesta di documenti non di prezzo: manuali, schede tecniche,
   certificati di conformità, copie di fatture/garanzie già emesse.
5. **amministrativa** — solleciti di pagamento, problemi di fatturazione, reclami su un
   ordine già concluso, comunicazioni su appuntamenti/assistenza. Non genera un preventivo.
6. **spam** — newsletter, marketing di terzi, phishing, email non pertinenti al business.

## Priorità in caso di segnali multipli

`permuta` > `preventivo_macchina`/`preventivo_ricambio` > `richiesta_documentale` >
`amministrativa` > `spam`. Un'email è quasi sempre riconducibile a una sola classe
dominante: scegliere quella più specifica, non la più generica.

## Bias di classificazione (importante)

Il costo di un falso negativo su spam/amministrativa (un vero preventivo scartato) è molto
più alto del costo opposto. In caso di dubbio reale tra due classi, preferire quella che
porta a revisione umana (`preventivo_*` o `permuta`) piuttosto che `spam`/`amministrativa`.
Nessuna classificazione sostituisce mai un prezzo: quello viene sempre dal DB (regola d'oro 1).

## Estrazione (T2.3)

Per `preventivo_macchina`/`preventivo_ricambio`/`permuta`, estrarre quando presenti:
marca, modello (anche parziale/impreciso — verrà poi fatto match fuzzy contro il catalogo),
quantità, urgenza (parole come "urgente", "il prima possibile", una data esplicita),
riferimenti a ordini/preventivi passati (numero ordine, "come l'ultima volta"). Per `permuta`
estrarre solo i dati identificativi dell'usato (marca/modello/anno/ore se dette) — mai un
prezzo o una valutazione, quella resta sempre umana (regola d'oro 5).

## Edge case osservati

- Email con oggetto commerciale ma corpo vuoto/solo firma → probabile `spam` o email rimbalzata,
  non un preventivo reale.
- Cliente che chiede "quanto costa" senza indicare nessun prodotto → non classificabile con
  fiducia, preferire `preventivo_macchina` con nota di bassa confidenza piuttosto che scartare.
- Email miste (es. sollecito di pagamento + nuova richiesta prezzo nello stesso messaggio) →
  classificare in base al paragrafo prevalente; se davvero ambigua, `amministrativa` con
  segnalazione per revisione manuale.
