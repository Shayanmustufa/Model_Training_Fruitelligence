import { Client } from "pg";
import { reportDatabaseError, requireDevelopmentDatabaseUrl, requireProductionDatabaseUrl } from "./db-common";
import { compareMigrationHistory } from "./migration-baseline";

async function main() {
  const options = process.argv.slice(2);
  if (options.some(option => option !== "--production")) {
    console.error("Usage: npm run db:preflight -- [--production]");
    process.exitCode = 1;
    return;
  }
  const production = options.includes("--production");
  let connectionString: string;
  try {
    connectionString = production ? requireProductionDatabaseUrl() : requireDevelopmentDatabaseUrl();
  } catch {
    console.error(`Database preflight could not validate the ${production ? "production" : "development"} branch configuration. Check DIRECT_DATABASE_URL, APP_DATABASE_ENV and neon.project.json before retrying.`);
    process.exitCode = 1;
    return;
  }
  const client = new Client({ connectionString, connectionTimeoutMillis: 10_000, statement_timeout: 15_000 });
  await client.connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const result = await client.query<{
      ledger: string | null; existingOperations: string | null; currentUserTable: string | null; postgis: boolean; spatial: string | null;
    }>(`SELECT to_regclass('drizzle.__drizzle_migrations')::text AS ledger,
        to_regclass('public.exhibition_operation_sites')::text AS "existingOperations",
        to_regclass('public."user"')::text AS "currentUserTable",
        EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis') AS postgis,
        to_regclass('exhibition_spatial.boundary_revisions')::text AS spatial`);
    const schema = result.rows[0];
    const applied = schema.ledger
      ? (await client.query<{ hash: string; createdAt: string }>(
        'SELECT hash, created_at AS "createdAt" FROM drizzle.__drizzle_migrations ORDER BY created_at, id',
      )).rows : [];
    const history = compareMigrationHistory(applied);
    const untrackedTables = applied.length === 0 && Boolean(schema.existingOperations || schema.currentUserTable);
    console.log(JSON.stringify({
      branch: production ? "production" : "development", ...history, untrackedTables,
      postgisInstalled: schema.postgis, indexedBoundaryTablePresent: Boolean(schema.spatial),
    }, null, 2));
    if (history.mismatchAt !== null || untrackedTables) process.exitCode = 1;
  } finally {
    await client.query("ROLLBACK").catch(() => undefined);
    await client.end();
  }
}

main().catch((error: unknown) => reportDatabaseError("Database preflight", error));
