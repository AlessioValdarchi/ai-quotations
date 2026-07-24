ALTER TABLE "caselle_email" ADD COLUMN "cartella_inviati" varchar(256) DEFAULT 'Sent' NOT NULL;--> statement-breakpoint
ALTER TABLE "caselle_email" ADD COLUMN "smtp_host" varchar(256);--> statement-breakpoint
ALTER TABLE "caselle_email" ADD COLUMN "smtp_port" integer;--> statement-breakpoint
ALTER TABLE "caselle_email" ADD COLUMN "smtp_secure" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "caselle_email" ADD COLUMN "smtp_user" varchar(256);--> statement-breakpoint
ALTER TABLE "caselle_email" ADD COLUMN "credenziali_invio_cifrate" text;--> statement-breakpoint
ALTER TABLE "caselle_email" ADD COLUMN "ultimo_errore" text;--> statement-breakpoint
ALTER TABLE "caselle_email" ADD COLUMN "ultimo_poll_at" timestamp with time zone;