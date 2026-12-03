import { readFile, stat } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import { user } from "../src/lib/db/auth-schema";
import { adminAccounts } from "../src/lib/db/schema";
import { importCatalog, prepareCatalogImport } from "../src/lib/operations/catalog-import";
import { operationSiteId } from "../src/lib/operations/live-contract";
import { databaseUrl, reportDatabaseError, requireDevelopmentDatabaseUrl, requireProductionDatabaseUrl } from "./db-common";

async function main() {
  const [file, ...options] = process.argv.slice(2);
  if (!file || options.some(option => option !== "--apply" && option !== "--production")) {
    throw new Error("Usage: npm run operations:import-catalog -- <file> [--apply] [--production]");
  }
  if ((await stat(file)).size > 1_000_000) throw new Error("Catalog files must be at most 1 MB.");
  const commands = prepareCatalogImport(JSON.parse(await readFile(file, "utf8")));
  if (!options.includes("--apply")) {
    console.log(`Catalog dry run passed for ${commands.length} record(s). No connection was opened.`);
    return;
  }
  const connectionString = options.includes("--production") ? requireProductionDatabaseUrl() : requireDevelopmentDatabaseUrl();
  if (decodeURIComponent(databaseUrl(connectionString).username) === "fyp_runtime") throw new Error("Import requires the database owner.");
  const siteId = operationSiteId.parse(process.env.OPERATIONS_SITE_ID);
  const email = process.env.OPERATIONS_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) throw new Error("Set OPERATIONS_ADMIN_EMAIL to an enabled site supervisor.");
  const client = new Client({ connectionString, connectionTimeoutMillis: 10_000, statement_timeout: 30_000 });
  await client.connect();
  try {
    const db = drizzle(client);
    const applied = await db.transaction(async tx => {
      const [admin] = await tx.select({ id: user.id }).from(user).innerJoin(adminAccounts, eq(adminAccounts.userId, user.id))
        .where(and(eq(user.email, email), eq(user.emailVerified, true), eq(adminAccounts.enabled, true)));
      if (!admin) throw new Error("Use an enabled verified administrator.");
      return importCatalog(tx, admin.id, siteId, commands);
    });
    console.log(`Imported ${applied} record(s). ${commands.length - applied} record(s) were already applied.`);
  } finally { await client.end(); }
}

main().catch((error: unknown) => reportDatabaseError("Operations catalog import", error));
