import { Client } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { requireDevelopmentDatabaseUrl, reportDatabaseError } from "./db-common";

async function main() {
  // Production migrations are deliberately deferred to the reviewed deployment phase.
  const client = new Client({ connectionString: requireDevelopmentDatabaseUrl(), connectionTimeoutMillis: 10_000, statement_timeout: 60_000, lock_timeout: 10_000 });
  await client.connect();
  try {
    await client.query("SELECT pg_advisory_lock(700000008)");
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    console.log("Development migrations applied.");
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => reportDatabaseError("Migration", error));
