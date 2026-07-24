import { createDb, type Db } from "@ai-quotations/shared/db";

// Singleton Db per il processo web (un solo Pool pg riusato tra le richieste). Lazy: la
// connessione si apre alla prima query, non all'import (l'edge middleware non deve toccarlo).
let cached: Db | undefined;

export function getDb(): Db {
  return (cached ??= createDb());
}
