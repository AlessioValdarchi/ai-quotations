import type { QuotePdfInput, QuotePdfLine } from "./types.js";

function formatEuro(n: number): string {
  return `€${n.toFixed(2)}`;
}

function renderRow(riga: QuotePdfLine): string {
  if (riga.prezzo) {
    const p = riga.prezzo;
    return `<tr>
      <td>${riga.descrizione}</td>
      <td>${riga.quantita}</td>
      <td>${formatEuro(p.prezzoUnitarioNetto)}</td>
      <td>${formatEuro(p.totale)}</td>
    </tr>`;
  }
  return `<tr>
    <td>${riga.descrizione}</td>
    <td>${riga.quantita}</td>
    <td colspan="2">da verificare</td>
  </tr>`;
}

function totaleComplessivo(righe: QuotePdfLine[]): number {
  return righe.reduce((sum, r) => sum + (r.prezzo?.totale ?? 0), 0);
}

// HTML/CSS puro, zero LLM (regola d'oro 1): ogni importo viene da PriceBreakdown già
// calcolato in T3.3, le righe senza prezzo mostrano "da verificare" invece di un numero.
export function renderQuotePdfHtml(input: QuotePdfInput): string {
  const righeHtml = input.righe.map(renderRow).join("\n");
  const totale = totaleComplessivo(input.righe);

  return `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8" />
<style>
  body { font-family: Arial, sans-serif; font-size: 12px; color: #222; padding: 32px; }
  .brand { display: flex; align-items: center; gap: 10px; margin-bottom: 24px; color: #173d2b; }
  .brand svg { display: block; flex: none; }
  .brand-name { font-size: 18px; font-weight: bold; letter-spacing: -0.02em; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0; }
  th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: left; }
  .totale { text-align: right; font-weight: bold; margin-top: 8px; }
  .condizioni { margin-top: 32px; font-size: 10px; color: #555; }
</style>
</head>
<body>
  <header class="brand">
    <svg aria-hidden="true" width="40" height="40" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
      <rect width="48" height="48" rx="11" fill="#173d2b" />
      <path d="M37 9c-9 0-16 4-17 13 9 0 16-4 17-13Z" fill="#b9d479" />
      <path d="M11 28c6-3 13-3 19 0M11 34c9-4 17-4 26 0M19 39c6-2 12-2 18 0"
        fill="none" stroke="#f3f6e8" stroke-width="2.2" stroke-linecap="round" />
    </svg>
    <span class="brand-name">AI Quotations</span>
  </header>
  <h1>Preventivo ${input.numeroPreventivo}</h1>
  <p>Data: ${input.data}</p>
  <p>Cliente: ${input.clienteNome ?? "(non specificato)"}</p>

  <table>
    <thead>
      <tr><th>Descrizione</th><th>Quantità</th><th>Prezzo unitario</th><th>Totale</th></tr>
    </thead>
    <tbody>
      ${righeHtml}
    </tbody>
  </table>

  <p class="totale">Totale complessivo: ${formatEuro(totale)}</p>

  <div class="condizioni">
    <p>Condizioni generali: prezzi IVA inclusa dove indicato, salvo diversamente specificato.
    Le righe segnate "da verificare" richiedono conferma prima dell'emissione dell'ordine.</p>
    <p>Preventivo valido ${input.validitaGiorni} giorni dalla data di emissione.</p>
  </div>
</body>
</html>`;
}
