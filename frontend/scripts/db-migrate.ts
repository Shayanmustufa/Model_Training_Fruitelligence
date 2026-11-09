import { Client } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { requireDevelopmentDatabaseUrl, requireProductionDatabaseUrl, reportDatabaseError } from "./db-common";

async function main() {
  const production = process.argv.includes("--production");
  if (process.argv.slice(2).some((arg) => arg !== "--production")) throw new Error("Unknown migration option.");
  const client = new Client({ connectionString: production ? requireProductionDatabaseUrl() : requireDevelopmentDatabaseUrl(), connectionTimeoutMillis: 10_000, statement_timeout: 60_000, lock_timeout: 10_000 });
  await client.connect();
  try {
    await client.query("SELECT pg_advisory_lock(700000008)");
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    console.log(`${production ? "Production" : "Development"} migrations applied.`);
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => reportDatabaseError("Migration", error));
