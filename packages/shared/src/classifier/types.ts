import { z } from "zod";

export const EmailClassSchema = z.enum([
  "preventivo_macchina",
  "preventivo_ricambio",
  "permuta",
  "richiesta_documentale",
  "amministrativa",
  "spam",
]);
export type EmailClass = z.infer<typeof EmailClassSchema>;

// Uniche classi che generano un preventivo — le altre vengono classificate ma mai
// persistite in email_ricevute (decisione esplicita 2026-07-22, vedi PROGRESS.md).
export const QUOTE_CLASSES: readonly EmailClass[] = [
  "preventivo_macchina",
  "preventivo_ricambio",
  "permuta",
];

export const ClassificationResultSchema = z.object({
  class: EmailClassSchema,
  confidence: z.number().min(0).max(1),
});
export type ClassificationResult = z.infer<typeof ClassificationResultSchema>;
