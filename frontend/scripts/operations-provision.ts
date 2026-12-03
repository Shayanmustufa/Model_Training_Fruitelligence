import { Client } from "pg";
import { operationSiteId } from "../src/lib/operations/live-contract";
import { operationRoles } from "../src/lib/operations/permissions";
import { initialWorkflow } from "../src/lib/operations/workflow";
import { validUsername } from "../src/lib/auth/policy";
import { databaseUrl, reportDatabaseError, requireDevelopmentDatabaseUrl, requireProductionDatabaseUrl } from "./db-common";

async function main() {
  const options = process.argv.slice(2);
  const production = options.includes("--production");
  const revoke = options.includes("--revoke");
  if (options.some(arg => arg !== "--production" && arg !== "--revoke")) throw new Error("Unknown provisioning option.");
  const connectionString = production ? requireProductionDatabaseUrl() : requireDevelopmentDatabaseUrl();
  if (decodeURIComponent(databaseUrl(connectionString).username) === "fyp_runtime") throw new Error("Provisioning requires the database owner.");
  const id = operationSiteId.parse(process.env.OPERATIONS_SITE_ID);
  const name = process.env.OPERATIONS_SITE_NAME?.trim();
  const email = process.env.OPERATIONS_ADMIN_EMAIL?.trim().toLowerCase();
  const username = process.env.OPERATIONS_USERNAME?.trim().toLowerCase();
  const roles = [...new Set(process.env.OPERATIONS_SITE_ROLES?.split(",").map(item => item.trim()) ?? [])];
  if ((!revoke && !name) || (name?.length ?? 0) > 160 || !!email === !!username || (username && !validUsername(username)) ||
    !roles.length || roles.some(role => !operationRoles.some(item => item === role)))
    throw new Error("Provide the site name for provisioning, one administrator email or staff username, and at least one valid role.");
  const { events, ...snapshot } = initialWorkflow();
  void events;
  const client = new Client({ connectionString, connectionTimeoutMillis: 10_000, statement_timeout: 15_000 });
  await client.connect();
  try {
    await client.query("BEGIN");
    const account = username ? await client.query(
      `SELECT u.id FROM "user" u WHERE u.username = $1
        AND NOT EXISTS (SELECT 1 FROM admin_accounts a WHERE a.user_id = u.id)
        AND EXISTS (SELECT 1 FROM account p WHERE p.user_id = u.id AND p.provider_id = 'credential')
        AND NOT EXISTS (SELECT 1 FROM account p WHERE p.user_id = u.id AND p.provider_id <> 'credential')`, [username],
    ) : await client.query(
      'SELECT u.id FROM "user" u JOIN admin_accounts a ON a.user_id = u.id WHERE u.email = $1 AND u.email_verified AND a.enabled', [email],
    );
    if (account.rowCount !== 1) throw new Error("Expected one eligible existing account.");
    if (!revoke) await client.query("INSERT INTO exhibition_operation_sites (id, name, snapshot) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING", [id, name, snapshot]);
    const existing = await client.query("SELECT name FROM exhibition_operation_sites WHERE id = $1 FOR UPDATE", [id]);
    if (!existing.rowCount || (!revoke && existing.rows[0].name !== name)) throw new Error("Operation site does not match the requested target.");
    const changes = revoke ? await client.query<{ role: string }>(
      "DELETE FROM exhibition_operation_assignments WHERE site_id = $1 AND user_id = $2 AND role = ANY($3::text[]) RETURNING role",
      [id, account.rows[0].id, roles],
    ) : await client.query<{ role: string }>(
      "INSERT INTO exhibition_operation_assignments (site_id, user_id, role) SELECT $1, $2, unnest($3::text[]) ON CONFLICT DO NOTHING RETURNING role",
      [id, account.rows[0].id, roles],
    );
    if (changes.rows.length) await client.query(
      `INSERT INTO admin_audit_logs (action, target_type, target_id, outcome)
       SELECT $1, 'operations_site_role', target, 'success' FROM unnest($2::text[]) AS items(target)`,
      [revoke ? "operations.role.revoke" : "operations.role.grant", changes.rows.map(row => `${id}/${account.rows[0].id}/${row.role}`)],
    );
    await client.query("COMMIT");
    console.log(revoke ? "Selected operation roles revoked." : "Operation site and role assignments provisioned.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => reportDatabaseError("Operations provisioning", error));
