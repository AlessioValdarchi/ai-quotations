CREATE EXTENSION IF NOT EXISTS "vector";--> statement-breakpoint
ALTER TABLE "prodotti" ADD COLUMN "embedding" vector(384);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "prodotti_embedding_idx" ON "prodotti" USING hnsw ("embedding" vector_cosine_ops);