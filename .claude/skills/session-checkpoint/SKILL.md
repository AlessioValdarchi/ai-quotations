---
name: session-checkpoint
description: Checkpoint di sessione quando il contesto è lungo (più task completati in una sessione continua) — riassunto per l'utente, verifica/allineamento di PROGRESS.md, handoff esplicito per la prossima sessione. Da auto-invocare quando la sessione si allunga, o su richiesta esplicita ("riassumi", "prepara la prossima sessione", "checkpoint").
---

# Session checkpoint

Non esiste un trigger automatico reale su "% di contesto" — questa skill si autoinvoca per
euristica (giudizio su quanti task/fix sono stati completati in sessione, non una metrica
precisa), oppure quando l'utente la chiede esplicitamente. Non sostituisce il protocollo di
chiusura per-task di `CLAUDE.md` (sezioni 3-4): quello resta obbligatorio per OGNI task. Questa
skill è un checkpoint trasversale, utile quando la sessione ha accumulato più task e il
contesto rischia di essere compattato prima che l'utente abbia un quadro d'insieme.

## Quando auto-invocarla

- La sessione ha completato **3+ task/fix** in modo continuativo senza un riepilogo d'insieme.
- L'utente chiede esplicitamente un riassunto, un handoff, "prepara la prossima sessione".
- Prima di un cambio di argomento importante, se la sessione corrente è stata lunga.

## Processo

1. **Verifica stato reale, non presunto.**
   - `git status --short` → tutto committato? Se no, segnalarlo prima di procedere (non
     lasciare lavoro non salvato prima di un checkpoint).
   - `git log --oneline -N` → confronta con `PROGRESS.md`: l'ultimo task loggato in
     "Stato attuale" corrisponde davvero all'ultimo commit di task? (In questa sessione è
     successo che un task fosse committato ma non loggato — vedi nota T3.1 in `PROGRESS.md`
     del 2026-07-23. Non fidarsi che "l'ho scritto prima" sia ancora vero.)

2. **Allinea PROGRESS.md se serve.** Se manca una voce di chiusura per un task già committato,
   scriverla ora seguendo il formato già in uso nel file (file toccati, criterio piano
   ✅/❌, decisioni, debiti aperti) — non rimandare, è la memoria fra sessioni.

3. **Riassunto in chat per l'utente** (conciso, un blocco per task):
   - Task completati in sessione, con il criterio di completamento del piano verificato
     (dal vivo quando possibile, non solo asserito).
   - Decisioni prese che deviano dal piano o che richiedono di essere ricordate.
   - Debiti/rischi aperti aggregati (non ripetere quelli già chiusi).
   - Prossimo task previsto, con diff/modello consigliato dal piano
     (`docs/piano_sviluppo_agente_preventivi_1.md`), così l'utente sa se cambiare modello.

4. **Handoff esplicito.** Dichiarare che `PROGRESS.md` è il punto di ripartenza: una nuova
   sessione deve leggerlo prima di ogni altra cosa (già previsto da `CLAUDE.md`, qui solo
   confermato che è davvero aggiornato in questo momento, non "dovrebbe esserlo").

## Cosa NON fare

- Non inventare uno stato "verificato" se non lo è stato — se un criterio è stato solo
  asserito e non testato dal vivo, dirlo esplicitamente nel riassunto.
- Non usare questa skill per evitare la chiusura per-task normale (protocollo CLAUDE.md) —
  è un livello in più, non un sostituto.
- Non aggiornare `PROGRESS.md` senza che i task siano stati approvati dall'utente, salvo il
  caso di recupero di un gap già approvato in precedenza (come il caso T3.1 di questa sessione).
