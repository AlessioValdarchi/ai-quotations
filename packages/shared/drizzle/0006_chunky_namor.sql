CREATE TABLE IF NOT EXISTS "audit_log" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"preventivo_id" integer,
	"utente_id" integer,
	"azione" varchar(64) NOT NULL,
	"dettaglio" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "righe_preventivo" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "righe_preventivo_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"preventivo_id" integer NOT NULL,
	"prodotto_id" integer,
	"descrizione" text,
	"quantita" numeric(10, 2) DEFAULT '1' NOT NULL,
	"prezzo_unitario" numeric(10, 2),
	"sconto_percentuale" numeric(5, 2) DEFAULT '0' NOT NULL,
	"imponibile" numeric(10, 2),
	"da_verificare" boolean DEFAULT false NOT NULL,
	"motivo_verifica" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_preventivo_id_preventivi_generati_id_fk" FOREIGN KEY ("preventivo_id") REFERENCES "public"."preventivi_generati"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_utente_id_utenti_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utenti"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "righe_preventivo" ADD CONSTRAINT "righe_preventivo_preventivo_id_preventivi_generati_id_fk" FOREIGN KEY ("preventivo_id") REFERENCES "public"."preventivi_generati"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "righe_preventivo" ADD CONSTRAINT "righe_preventivo_prodotto_id_prodotti_id_fk" FOREIGN KEY ("prodotto_id") REFERENCES "public"."prodotti"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
