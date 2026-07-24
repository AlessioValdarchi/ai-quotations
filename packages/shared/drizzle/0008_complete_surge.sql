ALTER TYPE "public"."stato_preventivo" ADD VALUE 'inviato';--> statement-breakpoint
ALTER TABLE "preventivi_generati" ADD COLUMN "inviato_message_id" varchar(998);--> statement-breakpoint
ALTER TABLE "preventivi_generati" ADD COLUMN "inviato_at" timestamp with time zone;