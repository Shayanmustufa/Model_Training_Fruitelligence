import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { Client } from "pg";
import { databaseUrl, requireDevelopmentDatabaseUrl, requireProductionDatabaseUrl, reportDatabaseError } from "./db-common";

/** Manual, owner-only provisioning. Never accepts command-line credentials. */
async function main() {
  const production = process.argv.includes("--production");
  if (process.argv.slice(2).some((arg) => arg !== "--production")) throw new Error("Unknown administrator setup option.");
  const connectionString = production ? requireProductionDatabaseUrl() : requireDevelopmentDatabaseUrl();
  if (decodeURIComponent(databaseUrl(connectionString).username) === "fyp_runtime") {
    throw new Error("Administrator provisioning requires the database owner.");
  }
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase() ?? "";
  const name = process.env.ADMIN_NAME?.trim() ?? "";
  const pattern = process.env.ADMIN_PATTERN?.split("-").map(Number);
  // Remove inputs from the inherited environment before asynchronous work.
  delete process.env.ADMIN_EMAIL;
  delete process.env.ADMIN_NAME;
  delete process.env.ADMIN_PATTERN;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !name || name.length > 100) {
    throw new Error("Provide valid ADMIN_EMAIL and ADMIN_NAME environment inputs.");
  }
  const normalizedPattern = pattern && pattern.length >= 6 && pattern.length <= 9 && new Set(pattern).size === pattern.length && pattern.every((dot) => Number.isInteger(dot) && dot >= 1 && dot <= 9) ? pattern.join("-") : null;
  if (!normalizedPattern) throw new Error("Provide ADMIN_PATTERN as six to nine unique dots separated by hyphens.");
  const client = new Client({ connectionString, connectionTimeoutMillis: 10_000, statement_timeout: 15_000 });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(800000008)");
    const existing = await client.query('SELECT id FROM "user" WHERE lower(email) = $1', [email]);
    if (existing.rowCount) throw new Error("This email already exists. Existing public accounts cannot be elevated by this script.");
    const id = randomUUID();
    await client.query(`INSERT INTO "user" (id, name, email, email_verified, two_factor_enabled)
      VALUES ($1, $2, $3, true, false)`, [id, name, email]);
    await client.query("INSERT INTO admin_accounts (user_id, enabled, pattern_hash) VALUES ($1, true, $2)", [id, await hashPassword(normalizedPattern)]);
    await client.query(`INSERT INTO admin_audit_logs (actor_user_id, action, target_type, target_id, outcome)
      VALUES ($1, 'account.bootstrap', 'administrator', $1, 'success')`, [id]);
    await client.query("COMMIT");
    console.log(`${production ? "Production" : "Development"} administrator created. Sign in at /admin/login.`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => reportDatabaseError("Administrator setup", error));
