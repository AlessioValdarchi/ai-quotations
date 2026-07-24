ALTER TYPE "public"."ruolo_utente" ADD VALUE 'viewer';--> statement-breakpoint
ALTER TABLE "utenti" ADD COLUMN "password_hash" text;