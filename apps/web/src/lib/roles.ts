// Tipo ruolo isolato in un modulo leaf senza dipendenze runtime: l'auth.config (edge
// middleware) può importarlo senza trascinare pg/drizzle. Ruoli attivi: admin/operatore;
// viewer predisposto ma non esposto in UI (T5.1, ui-spec §2.4).
export type Ruolo = "admin" | "operatore" | "viewer";
