import "server-only";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { attachDatabasePool } from "@vercel/functions";
import * as authSchema from "./auth-schema";
import * as appSchema from "./schema";
import * as workbenchSchema from "./workbench-schema";

type Database = ReturnType<typeof createDatabase>;
const cache = globalThis as typeof globalThis & { fypDatabase?: Database };

function createDatabase() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required for database operations.");
  const url = new URL(connectionString);
  if (!["postgres:", "postgresql:"].includes(url.protocol) || decodeURIComponent(url.username) !== "fyp_runtime" || !url.hostname.includes("-pooler.") || !url.hostname.endsWith(".neon.tech")) {
    throw new Error("Use the restricted fyp_runtime role on a pooled Neon endpoint.");
  }
  if (!["require", "verify-full"].includes(url.searchParams.get("sslmode") ?? "") || [...url.searchParams.keys()].some((key) => !["sslmode", "channel_binding"].includes(key))) {
    throw new Error("Database TLS certificate verification must remain enabled.");
  }
  url.searchParams.set("sslmode", "verify-full");
  const pool = new Pool({
    connectionString: url.toString(),
    max: 5,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 5_000,
    statement_timeout: 15_000,
    application_name: "agrovisoon-fyp",
    options: "-c timezone=UTC",
  });
  if (process.env.VERCEL) attachDatabasePool(pool);
  pool.on("error", () => console.error("Database connection failed."));
  return drizzle(pool, { schema: { ...authSchema, ...appSchema, ...workbenchSchema } });
}

/** Lazy initialization keeps builds and the existing session-only app independent of Neon. */
export function getDb(): Database {
  return cache.fypDatabase ??= createDatabase();
}
