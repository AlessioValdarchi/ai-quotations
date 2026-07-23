import puppeteer, { type Browser } from "puppeteer";
import { renderQuotePdfHtml } from "./render-template.js";
import type { QuotePdfInput } from "./types.js";

// Singleton lazy: il browser va lanciato una sola volta per processo, non ad ogni PDF
// (stesso pattern della pipeline embeddings in embed.ts). --no-sandbox serve per l'esecuzione
// in container Docker senza privilegi elevati.
let browserPromise: Promise<Browser> | undefined;

function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = puppeteer.launch({ args: ["--no-sandbox"] });
  }
  return browserPromise;
}

// HTML/CSS renderizzato da codice puro (regola d'oro 1, vedi render-template.ts) — Puppeteer
// qui si limita a rasterizzare in PDF, non genera né tocca alcun importo.
export async function generateQuotePdf(input: QuotePdfInput): Promise<Buffer> {
  const html = renderQuotePdfHtml(input);
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: "networkidle0" });
    const pdf = await page.pdf({ format: "a4", printBackground: true });
    return Buffer.from(pdf);
  } finally {
    await page.close();
  }
}

export async function closePdfBrowser(): Promise<void> {
  if (browserPromise) {
    const browser = await browserPromise;
    await browser.close();
    browserPromise = undefined;
  }
}
