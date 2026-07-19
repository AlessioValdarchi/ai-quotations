import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.js";

export function createDb(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) {
    throw new Error("DATABASE_URL non impostata");
  }
  const pool = new Pool({ connectionString });
  return drizzle({ client: pool, schema });
}

export type Db = ReturnType<typeof createDb>;
