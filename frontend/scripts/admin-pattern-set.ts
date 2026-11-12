import { hashPassword } from "better-auth/crypto";
import { Client } from "pg";
import { normalizePattern } from "../src/lib/auth/admin-pattern";
import { databaseUrl, requireDevelopmentDatabaseUrl, requireProductionDatabaseUrl, reportDatabaseError } from "./db-common";

async function main() {
  const production = process.argv.includes("--production");
  if (process.argv.slice(2).some((arg) => arg !== "--production")) throw new Error("Unknown administrator pattern option.");
  const connectionString = production ? requireProductionDatabaseUrl() : requireDevelopmentDatabaseUrl();
  if (decodeURIComponent(databaseUrl(connectionString).username) === "fyp_runtime") throw new Error("Pattern setup requires the database owner.");
  const pattern = normalizePattern(process.env.ADMIN_PATTERN?.split("-").map(Number));
  delete process.env.ADMIN_PATTERN;
  if (!pattern) throw new Error("Provide ADMIN_PATTERN as six to nine unique dots separated by hyphens.");
  const client = new Client({ connectionString, connectionTimeoutMillis: 10_000, statement_timeout: 15_000 });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(800000009)");
    const admins = await client.query("SELECT user_id FROM admin_accounts WHERE enabled = true FOR UPDATE");
    if (admins.rowCount !== 1) throw new Error("Pattern setup requires exactly one enabled administrator.");
    await client.query("UPDATE admin_accounts SET pattern_hash = $1 WHERE user_id = $2", [await hashPassword(pattern), admins.rows[0].user_id]);
    await client.query("INSERT INTO admin_audit_logs (actor_user_id, action, target_type, target_id, outcome) VALUES ($1, 'admin_pattern_provisioned', 'admin_account', $1, 'success')", [admins.rows[0].user_id]);
    await client.query("COMMIT");
    console.log(`${production ? "Production" : "Development"} administrator pattern configured.`);
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { await client.end(); }
}

main().catch((error: unknown) => reportDatabaseError("Administrator pattern setup", error));
