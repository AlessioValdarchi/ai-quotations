import fs from "node:fs/promises";
import path from "node:path";
import { generateQuotePdf, closePdfBrowser } from "./generate-pdf.js";
import type { QuotePdfInput } from "./types.js";

// Verifica dal vivo (tradizione del progetto): un PDF "professionale" non è verificabile
// solo da assert automatici — genera un file reale su disco per controllo visivo manuale.
const input: QuotePdfInput = {
  numeroPreventivo: "2026-999",
  data: "23/07/2026",
  clienteNome: "Mario Rossi",
  validitaGiorni: 30,
  righe: [
    {
      descrizione: "Filtro aria (FA-002)",
      quantita: 2,
      prezzo: {
        prodottoId: 1,
        quantita: 2,
        prezzoListinoUnitario: 11,
        scontoClienteRichiesto: 5,
        scontoApplicato: 5,
        prezzoUnitarioNetto: 10.45,
        imponibile: 20.9,
        iva: 4.6,
        totale: 25.5,
      },
    },
    { descrizione: "pezzo sconosciuto, da verificare", quantita: 1 },
  ],
};

const outDir = path.join(process.cwd(), ".cache", "pdf");
await fs.mkdir(outDir, { recursive: true });
const outPath = path.join(outDir, "verify-live.pdf");

const pdf = await generateQuotePdf(input);
await fs.writeFile(outPath, pdf);
await closePdfBrowser();

console.log(`PDF generato: ${outPath} (${pdf.length} byte) — apri il file per il controllo visivo.`);
