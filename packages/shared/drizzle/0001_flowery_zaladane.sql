CREATE TABLE IF NOT EXISTS "allegati_email" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "allegati_email_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"email_id" integer NOT NULL,
	"filename" varchar(256),
	"content_type" varchar(128) NOT NULL,
	"size" integer NOT NULL,
	"path" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "caselle_email" ADD COLUMN "host" varchar(256);--> statement-breakpoint
ALTER TABLE "caselle_email" ADD COLUMN "port" integer;--> statement-breakpoint
ALTER TABLE "caselle_email" ADD COLUMN "secure" boolean DEFAULT true NOT NULL;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "allegati_email" ADD CONSTRAINT "allegati_email_email_id_email_ricevute_id_fk" FOREIGN KEY ("email_id") REFERENCES "public"."email_ricevute"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
