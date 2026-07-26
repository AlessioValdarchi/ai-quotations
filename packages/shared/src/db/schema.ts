import {
  pgTable,
  pgEnum,
  integer,
  varchar,
  text,
  numeric,
  boolean,
  timestamp,
  jsonb,
  unique,
  index,
  vector,
} from "drizzle-orm/pg-core";

export const prodottoTipoEnum = pgEnum("prodotto_tipo", [
  "macchina",
  "ricambio",
  "accessorio",
]);
export const providerCasellaEnum = pgEnum("provider_casella", [
  "imap",
  "gmail",
  "microsoft",
]);
// viewer predisposto ma non esposto in UI (decisione T5.1, ui-spec §2.4): aggiungere un
// valore enum dopo costa una migrazione, adesso costa una riga. Ruoli attivi: admin/operatore.
export const ruoloUtenteEnum = pgEnum("ruolo_utente", [
  "admin",
  "operatore",
  "viewer",
]);
export const classificazioneEmailEnum = pgEnum("classificazione_email", [
  "preventivo_macchina",
  "preventivo_ricambio",
  "permuta",
  "richiesta_documentale",
  "amministrativa",
  "spam",
]);
export const statoEmailEnum = pgEnum("stato_email", [
  "nuovo",
  "elaborato",
  "escalation",
]);
export const statoPreventivoEnum = pgEnum("stato_preventivo", [
  "bozza",
  "approvato",
  "eliminato",
  // Terminale e idempotente (T5.6): impostato solo dall'invio, mai dall'AI.
  "inviato",
]);
export const statoPermutaEnum = pgEnum("stato_permuta", [
  "da_valutare",
  "valutato",
]);

export const utenti = pgTable(
  "utenti",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    nome: varchar({ length: 256 }).notNull(),
    email: varchar({ length: 256 }).notNull(),
    // scrypt hash (auth/password.ts). Nullable: gli utenti già in DB da T0.3 non ne avevano uno,
    // e l'assenza = "nessuna password impostata" → login rifiutato (fail closed in authenticateUser).
    passwordHash: text("password_hash"),
    ruolo: ruoloUtenteEnum().notNull().default("operatore"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [unique("utenti_email_unique").on(table.email)],
);

// RBAC: config per casella (T5.1). Credenziali sempre cifrate (regola d'oro 4),
// mai testo in chiaro; lookback_days/whitelist applicati a livello di fetch (regola 6).
// host/port servono solo per provider='imap' (ogni server IMAP è diverso); gmail/microsoft
// useranno endpoint noti nei rispettivi adapter (T1.2/T1.3), non servono qui.
export const caselleEmail = pgTable("caselle_email", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  nome: varchar({ length: 256 }).notNull(),
  provider: providerCasellaEnum().notNull(),
  indirizzo: varchar({ length: 256 }).notNull(),
  host: varchar({ length: 256 }),
  port: integer(),
  secure: boolean().notNull().default(true),
  credenzialiCifrate: text("credenziali_cifrate").notNull(),
  cartella: varchar({ length: 256 }).notNull().default("INBOX"),
  // Gmail usa "[Gmail]/Drafts", altri server IMAP variano (T4.3) — configurabile per casella.
  cartellaDrafts: varchar("cartella_drafts", { length: 256 }).notNull().default("Drafts"),
  // Posta inviata: APPEND del messaggio spedito (T5.6, per SMTP; Gmail/Graph lo fanno da soli).
  cartellaInviati: varchar("cartella_inviati", { length: 256 }).notNull().default("Sent"),
  // Parametri di INVIO (SMTP per provider='imap'; server distinto da quello IMAP di lettura).
  // Usati da T5.6. utente in chiaro (come indirizzo/host/port), password nel campo cifrato.
  smtpHost: varchar("smtp_host", { length: 256 }),
  smtpPort: integer("smtp_port"),
  smtpSecure: boolean("smtp_secure").notNull().default(true),
  smtpUser: varchar("smtp_user", { length: 256 }),
  // Credenziali di invio cifrate (AES-256-GCM, regola d'oro 4), separate da quelle di lettura.
  credenzialiInvioCifrate: text("credenziali_invio_cifrate"),
  lookbackDays: integer("lookback_days").notNull().default(2),
  whitelistMittenti: jsonb("whitelist_mittenti").$type<string[]>().notNull().default([]),
  attiva: boolean().notNull().default(true),
  // Stato operativo mostrato in pannello admin (ui-spec §3.5): ultimo_errore != null => "Errore";
  // scritti da T5.5 (polling), le colonne nascono qui perché il pannello le espone.
  ultimoErrore: text("ultimo_errore"),
  ultimoPollAt: timestamp("ultimo_poll_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const assegnazioniCaselle = pgTable(
  "assegnazioni_caselle",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    utenteId: integer("utente_id")
      .notNull()
      .references(() => utenti.id, { onDelete: "cascade" }),
    casellaId: integer("casella_id")
      .notNull()
      .references(() => caselleEmail.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("assegnazioni_utente_casella_unique").on(
      table.utenteId,
      table.casellaId,
    ),
  ],
);

export const clienti = pgTable("clienti", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  ragioneSociale: varchar("ragione_sociale", { length: 256 }).notNull(),
  email: varchar({ length: 256 }),
  telefono: varchar({ length: 64 }),
  partitaIva: varchar("partita_iva", { length: 32 }),
  scontoPercentuale: numeric("sconto_percentuale", { precision: 5, scale: 2 })
    .notNull()
    .default("0"),
  note: text(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const prodotti = pgTable(
  "prodotti",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    tipo: prodottoTipoEnum().notNull(),
    codice: varchar({ length: 128 }).notNull(),
    marca: varchar({ length: 128 }),
    modello: varchar({ length: 128 }),
    descrizione: text(),
    // Prezzo sempre dal DB (regola d'oro 1): l'LLM non lo genera né lo stima mai.
    prezzoListino: numeric("prezzo_listino", { precision: 10, scale: 2 }).notNull(),
    unitaMisura: varchar("unita_misura", { length: 16 }).notNull().default("pz"),
    disponibilita: integer().notNull().default(0),
    attivo: boolean().notNull().default(true),
    // Embedding semantico (T3.1, multilingual-e5-small, 384 dim) — nullable per permettere
    // re-index incrementale: NULL = da (ri)indicizzare, vedi db/embed-catalog.ts.
    embedding: vector("embedding", { dimensions: 384 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("prodotti_codice_unique").on(table.codice),
    index("prodotti_embedding_idx").using(
      "hnsw",
      table.embedding.op("vector_cosine_ops"),
    ),
  ],
);

export const compatibilita = pgTable(
  "compatibilita",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    ricambioId: integer("ricambio_id")
      .notNull()
      .references(() => prodotti.id, { onDelete: "cascade" }),
    macchinaId: integer("macchina_id")
      .notNull()
      .references(() => prodotti.id, { onDelete: "cascade" }),
    note: text(),
  },
  (table) => [
    unique("compatibilita_ricambio_macchina_unique").on(
      table.ricambioId,
      table.macchinaId,
    ),
  ],
);

export const emailRicevute = pgTable(
  "email_ricevute",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    casellaId: integer("casella_id")
      .notNull()
      .references(() => caselleEmail.id, { onDelete: "cascade" }),
    // Message-ID IMAP: chiave di deduplica per casella (criterio T1.4).
    messageId: varchar("message_id", { length: 998 }).notNull(),
    mittente: varchar({ length: 256 }).notNull(),
    oggetto: text(),
    corpo: text(),
    dataRicezione: timestamp("data_ricezione", { withTimezone: true }).notNull(),
    classificazione: classificazioneEmailEnum(),
    stato: statoEmailEnum().notNull().default("nuovo"),
    clienteId: integer("cliente_id").references(() => clienti.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("email_ricevute_casella_message_unique").on(
      table.casellaId,
      table.messageId,
    ),
  ],
);

// Allegati email: contenuto sul content store S3/MinIO (worker scrive, web legge via download
// route), qui solo la chiave dell'oggetto (colonna path) + metadati (mai il blob nel DB).
export const allegatiEmail = pgTable("allegati_email", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  emailId: integer("email_id")
    .notNull()
    .references(() => emailRicevute.id, { onDelete: "cascade" }),
  filename: varchar({ length: 256 }),
  contentType: varchar("content_type", { length: 128 }).notNull(),
  size: integer().notNull(),
  path: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const preventiviGenerati = pgTable("preventivi_generati", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  emailId: integer("email_id").references(() => emailRicevute.id),
  clienteId: integer("cliente_id").references(() => clienti.id),
  stato: statoPreventivoEnum().notNull().default("bozza"),
  totale: numeric({ precision: 10, scale: 2 }),
  pdfPath: text("pdf_path"),
  // Prosa editabile del corpo email (intro/note/chiusura). L'operatore la modifica dal dettaglio;
  // righe+totale restano generati dal DB e appesi in automatico (regola d'oro 1, mai prezzi a mano).
  // null = usa il template default. Alla creazione la valorizza la pipeline con la prosa LLM (T4.1).
  corpoRisposta: text("corpo_risposta"),
  // Riferimento della bozza scritta nei Drafts della casella (T4.3): serve a T5.3 per
  // sostituirla su modifica e rimuoverla su eliminazione. null se non esiste una bozza reale.
  draftUid: varchar("draft_uid", { length: 128 }),
  draftFolder: varchar("draft_folder", { length: 256 }),
  // Invio (T5.6): message-id del messaggio spedito e istante, per stato terminale idempotente e audit.
  inviatoMessageId: varchar("inviato_message_id", { length: 998 }),
  inviatoAt: timestamp("inviato_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// Storico per regressione motore pricing (criterio T3.3): righe preventivo passate,
// prezzo/sconto realmente applicati.
export const storicoPreventivi = pgTable("storico_preventivi", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  numeroPreventivo: varchar("numero_preventivo", { length: 64 }).notNull(),
  clienteId: integer("cliente_id")
    .notNull()
    .references(() => clienti.id),
  prodottoId: integer("prodotto_id")
    .notNull()
    .references(() => prodotti.id),
  quantita: numeric({ precision: 10, scale: 2 }).notNull(),
  prezzoUnitario: numeric("prezzo_unitario", { precision: 10, scale: 2 }).notNull(),
  scontoPercentuale: numeric("sconto_percentuale", { precision: 5, scale: 2 })
    .notNull()
    .default("0"),
  data: timestamp({ withTimezone: true }).notNull(),
});

// Permute: l'AI pre-compila la scheda, il prezzo dell'usato è sempre umano (regola d'oro 5).
export const permute = pgTable("permute", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  emailId: integer("email_id").references(() => emailRicevute.id),
  clienteId: integer("cliente_id").references(() => clienti.id),
  marca: varchar({ length: 128 }),
  modello: varchar({ length: 128 }),
  anno: integer(),
  oreLavoro: integer("ore_lavoro"),
  fotoPath: text("foto_path"),
  valutazioneUmana: numeric("valutazione_umana", { precision: 10, scale: 2 }),
  stato: statoPermutaEnum().notNull().default("da_valutare"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// Righe di un preventivo generato (T5.3): persistite per permettere la modifica per riga
// dall'operatore. prezzo/imponibile SEMPRE dal motore deterministico (T3.3), mai a mano.
// Riga senza prodotto/prezzo risolto → da_verificare=true col motivo (regola d'oro 1).
export const righePreventivo = pgTable("righe_preventivo", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  preventivoId: integer("preventivo_id")
    .notNull()
    .references(() => preventiviGenerati.id, { onDelete: "cascade" }),
  prodottoId: integer("prodotto_id").references(() => prodotti.id),
  descrizione: text(),
  quantita: numeric({ precision: 10, scale: 2 }).notNull().default("1"),
  prezzoUnitario: numeric("prezzo_unitario", { precision: 10, scale: 2 }),
  scontoPercentuale: numeric("sconto_percentuale", { precision: 5, scale: 2 })
    .notNull()
    .default("0"),
  imponibile: numeric({ precision: 10, scale: 2 }),
  daVerificare: boolean("da_verificare").notNull().default(false),
  motivoVerifica: text("motivo_verifica"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// Audit trail (T5.3, esteso in T5.6/T6.2): chi ha fatto cosa su un preventivo e quando.
// azione: approvato | modificato | eliminato | ripristinato | inviato (T5.6).
export const auditLog = pgTable("audit_log", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  preventivoId: integer("preventivo_id").references(() => preventiviGenerati.id, {
    onDelete: "set null",
  }),
  utenteId: integer("utente_id").references(() => utenti.id),
  azione: varchar({ length: 64 }).notNull(),
  dettaglio: text(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
