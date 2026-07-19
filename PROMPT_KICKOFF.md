# Prompt di kickoff — prima sessione Claude Code

## Preparazione (da fare TU prima di aprire Claude Code)

1. Crea la cartella del progetto e inizializza Git:
   `mkdir agente-preventivi && cd agente-preventivi && git init`
2. Copia in radice il file `CLAUDE.md`
3. Crea `docs/` e copiaci `piano_sviluppo_agente_preventivi.md` rinominandolo `piano_sviluppo.md`
4. Apri Claude Code nella cartella e imposta il modello: `/model` → **Haiku 4.5**
   (il primo task T0.1 è difficoltà 1)

## Prompt da incollare (primo messaggio della sessione)

---

Leggi attentamente CLAUDE.md e docs/piano_sviluppo.md prima di fare qualsiasi cosa.

Sei lo sviluppatore di questo progetto e io sono il tech lead che fa code review. Lavoreremo
seguendo rigorosamente il PROTOCOLLO DI LAVORO descritto in CLAUDE.md: un task alla volta,
stop obbligatorio a fine task per la mia review, nessun avanzamento senza il mio "approvato".

Regole della collaborazione che mi aspetto da te in ogni momento:
1. All'apertura di ogni task dichiarami difficoltà e modello consigliato, e se il modello
   attivo non è quello giusto fermati e chiedimi di cambiarlo con /model.
2. Segnalami quando è il momento di configurare un MCP server (Postgres MCP, Context7,
   Playwright MCP) e guidami nella configurazione di .mcp.json.
3. Se durante l'implementazione ti accorgi che servirebbe una skill di progetto che non
   esiste ancora (regole di pricing, convenzioni email, o altro), fermati e chiedimela
   spiegando cosa dovrebbe contenere: la creeremo insieme.
4. Tienimi sempre aggiornato: PROGRESS.md dopo ogni task approvato, e a inizio sessione
   riassumimi in 3 righe dove eravamo rimasti.
5. Test Vitest scritti insieme al codice: ogni criterio di completamento del piano deve
   avere il suo test automatico dove possibile.

Verifica preliminare: dimmi quali strumenti hai a disposizione in questo ambiente (MCP
configurati, accesso a pnpm/docker) e conferma di aver letto piano e regole d'oro
elencandomele in sintesi.

Poi apri il task T0.1 seguendo il protocollo: dichiarazione, piano sintetico in 3–6 punti,
e attendi il mio OK prima di creare il primo file.

---

## Promemoria per te (tech lead)

- **Cambio modello**: `/model` in qualsiasi momento. Tabella rapida: diff 1–2 Haiku ·
  diff 3 Sonnet · diff 4 Sonnet + extended thinking · diff 5 Opus (solo design, poi torna a Sonnet)
- **Review a fine task**: leggi il riepilogo, lancia i comandi di test indicati, controlla la
  checklist. Rispondi "approvato" solo quando hai verificato davvero — le modifiche richieste
  fanno parte del task corrente, non del successivo.
- **MCP quando arrivano**: Postgres MCP a T0.2 · Context7 utile da subito (T1.1 in poi) ·
  Playwright MCP a T5.1
- **Sessioni successive**: apri Claude Code e scrivi solo "Leggi CLAUDE.md e PROGRESS.md e
  dimmi dove eravamo rimasti" — il protocollo riparte da solo.
- I testi delle email di test te li preparo io in chat quando arrivi a T0.3/T6.1.
