CREATE TYPE "public"."classificazione_email" AS ENUM('preventivo_macchina', 'preventivo_ricambio', 'permuta', 'richiesta_documentale', 'amministrativa', 'spam');--> statement-breakpoint
CREATE TYPE "public"."prodotto_tipo" AS ENUM('macchina', 'ricambio', 'accessorio');--> statement-breakpoint
CREATE TYPE "public"."provider_casella" AS ENUM('imap', 'gmail', 'microsoft');--> statement-breakpoint
CREATE TYPE "public"."ruolo_utente" AS ENUM('admin', 'operatore');--> statement-breakpoint
CREATE TYPE "public"."stato_email" AS ENUM('nuovo', 'elaborato', 'escalation');--> statement-breakpoint
CREATE TYPE "public"."stato_permuta" AS ENUM('da_valutare', 'valutato');--> statement-breakpoint
CREATE TYPE "public"."stato_preventivo" AS ENUM('bozza', 'approvato', 'eliminato');--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "assegnazioni_caselle" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "assegnazioni_caselle_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"utente_id" integer NOT NULL,
	"casella_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assegnazioni_utente_casella_unique" UNIQUE("utente_id","casella_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "caselle_email" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "caselle_email_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"nome" varchar(256) NOT NULL,
	"provider" "provider_casella" NOT NULL,
	"indirizzo" varchar(256) NOT NULL,
	"credenziali_cifrate" text NOT NULL,
	"cartella" varchar(256) DEFAULT 'INBOX' NOT NULL,
	"lookback_days" integer DEFAULT 2 NOT NULL,
	"whitelist_mittenti" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"attiva" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "clienti" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "clienti_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"ragione_sociale" varchar(256) NOT NULL,
	"email" varchar(256),
	"telefono" varchar(64),
	"partita_iva" varchar(32),
	"sconto_percentuale" numeric(5, 2) DEFAULT '0' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "compatibilita" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "compatibilita_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"ricambio_id" integer NOT NULL,
	"macchina_id" integer NOT NULL,
	"note" text,
	CONSTRAINT "compatibilita_ricambio_macchina_unique" UNIQUE("ricambio_id","macchina_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "email_ricevute" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "email_ricevute_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"casella_id" integer NOT NULL,
	"message_id" varchar(998) NOT NULL,
	"mittente" varchar(256) NOT NULL,
	"oggetto" text,
	"corpo" text,
	"data_ricezione" timestamp with time zone NOT NULL,
	"classificazione" "classificazione_email",
	"stato" "stato_email" DEFAULT 'nuovo' NOT NULL,
	"cliente_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_ricevute_casella_message_unique" UNIQUE("casella_id","message_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "permute" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "permute_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"email_id" integer,
	"cliente_id" integer,
	"marca" varchar(128),
	"modello" varchar(128),
	"anno" integer,
	"ore_lavoro" integer,
	"foto_path" text,
	"valutazione_umana" numeric(10, 2),
	"stato" "stato_permuta" DEFAULT 'da_valutare' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "preventivi_generati" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "preventivi_generati_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"email_id" integer,
	"cliente_id" integer,
	"stato" "stato_preventivo" DEFAULT 'bozza' NOT NULL,
	"totale" numeric(10, 2),
	"pdf_path" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "prodotti" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "prodotti_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"tipo" "prodotto_tipo" NOT NULL,
	"codice" varchar(128) NOT NULL,
	"marca" varchar(128),
	"modello" varchar(128),
	"descrizione" text,
	"prezzo_listino" numeric(10, 2) NOT NULL,
	"unita_misura" varchar(16) DEFAULT 'pz' NOT NULL,
	"disponibilita" integer DEFAULT 0 NOT NULL,
	"attivo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prodotti_codice_unique" UNIQUE("codice")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "storico_preventivi" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "storico_preventivi_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"numero_preventivo" varchar(64) NOT NULL,
	"cliente_id" integer NOT NULL,
	"prodotto_id" integer NOT NULL,
	"quantita" numeric(10, 2) NOT NULL,
	"prezzo_unitario" numeric(10, 2) NOT NULL,
	"sconto_percentuale" numeric(5, 2) DEFAULT '0' NOT NULL,
	"data" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "utenti" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "utenti_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"nome" varchar(256) NOT NULL,
	"email" varchar(256) NOT NULL,
	"ruolo" "ruolo_utente" DEFAULT 'operatore' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "utenti_email_unique" UNIQUE("email")
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "assegnazioni_caselle" ADD CONSTRAINT "assegnazioni_caselle_utente_id_utenti_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utenti"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "assegnazioni_caselle" ADD CONSTRAINT "assegnazioni_caselle_casella_id_caselle_email_id_fk" FOREIGN KEY ("casella_id") REFERENCES "public"."caselle_email"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "compatibilita" ADD CONSTRAINT "compatibilita_ricambio_id_prodotti_id_fk" FOREIGN KEY ("ricambio_id") REFERENCES "public"."prodotti"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "compatibilita" ADD CONSTRAINT "compatibilita_macchina_id_prodotti_id_fk" FOREIGN KEY ("macchina_id") REFERENCES "public"."prodotti"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "email_ricevute" ADD CONSTRAINT "email_ricevute_casella_id_caselle_email_id_fk" FOREIGN KEY ("casella_id") REFERENCES "public"."caselle_email"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "email_ricevute" ADD CONSTRAINT "email_ricevute_cliente_id_clienti_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clienti"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "permute" ADD CONSTRAINT "permute_email_id_email_ricevute_id_fk" FOREIGN KEY ("email_id") REFERENCES "public"."email_ricevute"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "permute" ADD CONSTRAINT "permute_cliente_id_clienti_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clienti"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "preventivi_generati" ADD CONSTRAINT "preventivi_generati_email_id_email_ricevute_id_fk" FOREIGN KEY ("email_id") REFERENCES "public"."email_ricevute"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "preventivi_generati" ADD CONSTRAINT "preventivi_generati_cliente_id_clienti_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clienti"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "storico_preventivi" ADD CONSTRAINT "storico_preventivi_cliente_id_clienti_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clienti"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "storico_preventivi" ADD CONSTRAINT "storico_preventivi_prodotto_id_prodotti_id_fk" FOREIGN KEY ("prodotto_id") REFERENCES "public"."prodotti"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
