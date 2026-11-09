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
  const password = process.env.ADMIN_PASSWORD ?? "";
  // Remove inputs from the inherited environment before asynchronous work.
  delete process.env.ADMIN_EMAIL;
  delete process.env.ADMIN_NAME;
  delete process.env.ADMIN_PASSWORD;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !name || name.length > 100) {
    throw new Error("Provide valid ADMIN_EMAIL and ADMIN_NAME environment inputs.");
  }
  if (password.length < 20 || password.length > 128 || new Set(password).size < 10 || /^(password|admin|agrovisoon|qwerty)/i.test(password)) {
    throw new Error("Provide a unique, randomly generated ADMIN_PASSWORD of 20–128 characters. Store it in your password manager.");
  }
  const passwordHash = await hashPassword(password);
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
    await client.query(`INSERT INTO account (id, account_id, provider_id, user_id, password, updated_at)
      VALUES ($1, $2, 'credential', $2, $3, now())`, [randomUUID(), id, passwordHash]);
    await client.query("INSERT INTO admin_accounts (user_id, enabled) VALUES ($1, true)", [id]);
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
