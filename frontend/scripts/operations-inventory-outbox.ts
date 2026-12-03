import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import { inventoryOutbox } from "../src/lib/operations/inventory-outbox";
import { operationSiteId } from "../src/lib/operations/live-contract";
import { databaseUrl, reportDatabaseError, requireDevelopmentDatabaseUrl, requireProductionDatabaseUrl } from "./db-common";

async function main() {
  const options = process.argv.slice(2);
  const production = options.includes("--production");
  const [action, revisionText, receipt, ...extra] = options.filter(option => option !== "--production");
  if (!["next", "baseline", "ack"].includes(action) || extra.length ||
    (action === "ack" ? !revisionText || !/^\d+$/.test(revisionText) || !receipt : revisionText !== undefined))
    throw new Error("Use baseline, next, or ack with an event revision and downstream receipt reference.");
  const siteId = operationSiteId.parse(process.env.OPERATIONS_SITE_ID);
  const connectionString = production ? requireProductionDatabaseUrl() : requireDevelopmentDatabaseUrl();
  if (decodeURIComponent(databaseUrl(connectionString).username) === "fyp_runtime") throw new Error("Outbox handoff requires the database owner.");
  const client = new Client({ connectionString, connectionTimeoutMillis: 10_000, statement_timeout: 15_000 });
  await client.connect();
  try {
    const outbox = inventoryOutbox(drizzle(client));
    if (action === "baseline") console.log(JSON.stringify(await outbox.baseline(siteId)));
    else if (action === "next") console.log(JSON.stringify(await outbox.next(siteId)));
    else console.log(JSON.stringify(await outbox.acknowledge(siteId, Number(revisionText), receipt.trim())));
  } finally { await client.end(); }
}

main().catch((error: unknown) => reportDatabaseError("Inventory outbox", error));
