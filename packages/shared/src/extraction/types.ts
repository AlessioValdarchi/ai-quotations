import { z } from "zod";

// I provider LLM (Groq osservato dal vivo) spesso restituiscono JSON `null` per un campo
// opzionale assente invece di ometterlo del tutto — Zod .optional() da solo accetta solo
// `undefined`. .nullish() + transform normalizza entrambi i casi a `undefined`.
function nullableOptionalString() {
  return z
    .string()
    .nullish()
    .transform((v) => v ?? undefined);
}

// Marca/modello della MACCHINA coinvolta: per preventivo_macchina è il prodotto richiesto,
// per preventivo_ricambio è la macchina a cui il ricambio è destinato (i clienti descrivono
// i ricambi così: "una lama per il mio rasaerba X"). descrizioneLibera tiene il testo
// originale (utile per il matching fuzzy col catalogo in un task successivo).
export const ExtractedProductLineSchema = z.object({
  marca: nullableOptionalString(),
  modello: nullableOptionalString(),
  descrizioneLibera: z.string(),
  quantita: z.number().int().positive().default(1),
});
export type ExtractedProductLine = z.infer<typeof ExtractedProductLineSchema>;

// Dati identificativi dell'usato per una permuta — MAI un prezzo/valutazione qui
// (regola d'oro 5: la valutazione dell'usato è sempre umana).
export const ExtractedUsatoSchema = z.object({
  marca: nullableOptionalString(),
  modello: nullableOptionalString(),
  anno: z.number().int().nullish().transform((v) => v ?? undefined),
  oreLavoro: z.number().int().nullish().transform((v) => v ?? undefined),
});
export type ExtractedUsato = z.infer<typeof ExtractedUsatoSchema>;

export const ExtractedEmailDataSchema = z.object({
  prodotti: z.array(ExtractedProductLineSchema),
  clienteNome: nullableOptionalString(),
  urgente: z.boolean().default(false),
  riferimentoOrdinePassato: nullableOptionalString(),
  usato: ExtractedUsatoSchema.nullish().transform((v) => v ?? undefined),
});
export type ExtractedEmailData = z.infer<typeof ExtractedEmailDataSchema>;
