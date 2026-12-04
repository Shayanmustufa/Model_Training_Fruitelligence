import assert from "node:assert/strict";
import { Client } from "pg";
import { requireDevelopmentDatabaseUrl, requireProductionDatabaseUrl, requireProductionRuntimeUrl, requireRuntimeUrl, reportDatabaseError } from "./db-common";

async function main() {
  const production = process.argv.includes("--production");
  if (process.argv.slice(2).some((arg) => arg !== "--production")) throw new Error("Unknown database check option.");
  if (production) requireProductionDatabaseUrl();
  else requireDevelopmentDatabaseUrl();
  const client = new Client({ connectionString: production ? requireProductionRuntimeUrl() : requireRuntimeUrl(), connectionTimeoutMillis: 10_000, statement_timeout: 15_000 });
  await client.connect();
  try {
    const identity = await client.query("SELECT current_user AS name");
    assert.equal(identity.rows[0].name, "fyp_runtime");
    const role = await client.query(`SELECT rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls FROM pg_roles WHERE rolname = current_user`);
    assert(Object.values(role.rows[0]).every((value) => value === false));
    const memberships = await client.query("SELECT 1 FROM pg_auth_members WHERE member = (SELECT oid FROM pg_roles WHERE rolname = current_user)");
    assert.equal(memberships.rowCount, 0);
    const tables = await client.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`);
    const expected = ["user", "session", "account", "verification", "two_factor", "rate_limit", "admin_accounts", "visitors", "visitor_sessions", "health_profiles", "consents", "scans", "subscribers", "app_settings", "admin_audit_logs", "workbench_submissions", "workbench_images", "workbench_image_chunks", "workbench_pull_leases"];
    const postgisTables = new Set(["spatial_ref_sys", "geometry_columns", "geography_columns"]);
    const operationPrivileges: Record<string, boolean[]> = {
      geofencing_preview_workspaces: [true, true, false, false],
      exhibition_operation_sites: [true, false, false, false],
      exhibition_operation_assignments: [true, false, false, false],
      exhibition_operation_events: [true, true, false, false],
      exhibition_operation_rule_sets: [true, false, false, false],
      exhibition_operation_trace_tokens: [true, true, false, false],
      exhibition_operation_consignment_tokens: [true, true, false, false],
      exhibition_operation_inventory_outbox: [false, true, false, false],
      exhibition_operation_attachments: [true, true, false, false],
    };
    assert.deepEqual(tables.rows.map((row: { table_name: string }) => row.table_name).filter((name: string) => !postgisTables.has(name)).sort(), [...expected, ...Object.keys(operationPrivileges)].sort());
    for (const { table_name: name } of tables.rows as { table_name: string }[]) {
      if (postgisTables.has(name)) continue; // Extension-owned metadata has its own ACL policy.
      const privileges = await client.query(`SELECT
        has_table_privilege(current_user, $1, 'SELECT') AS read,
        has_table_privilege(current_user, $1, 'INSERT') AS insert,
        has_table_privilege(current_user, $1, 'UPDATE') AS update,
        has_table_privilege(current_user, $1, 'DELETE') AS delete,
        has_table_privilege(current_user, $1, 'TRUNCATE') AS truncate`, [`public."${name}"`]);
      const p = privileges.rows[0];
      assert.equal(p.truncate, false);
      if (name in operationPrivileges) {
        assert.deepEqual([p.read, p.insert, p.update, p.delete], operationPrivileges[name], name);
        continue;
      }
      assert.equal(p.read, true);
      if (name === "admin_accounts") assert.deepEqual([p.insert, p.update, p.delete], [false, false, false]);
      else if (name === "app_settings") assert.deepEqual([p.insert, p.update, p.delete], [false, true, false]);
      else if (name === "admin_audit_logs") assert.deepEqual([p.insert, p.update, p.delete], [true, false, false]);
      else assert.deepEqual([p.insert, p.update, p.delete], [true, true, true]);
    }
    for (const [table, column, privilege] of [
      ["geofencing_preview_workspaces", "revision", "UPDATE"],
      ["geofencing_preview_workspaces", "snapshot", "UPDATE"],
      ["exhibition_operation_sites", "revision", "UPDATE"],
      ["exhibition_operation_sites", "snapshot", "UPDATE"],
      ...["exhibition_operation_trace_tokens", "exhibition_operation_consignment_tokens"].flatMap(table =>
        ["token", "issued_at", "revoked_at"].map(column => [table, column, "UPDATE"])),
      ...["site_id", "revision", "acknowledged_at"].map(column => ["exhibition_operation_inventory_outbox", column, "SELECT"]),
    ]) {
      const grant = await client.query("SELECT has_column_privilege(current_user, $1, $2, $3) AS allowed", [table, column, privilege]);
      assert.equal(grant.rows[0].allowed, true, `${table}.${column} ${privilege}`);
    }
    const schema = await client.query("SELECT has_schema_privilege(current_user, 'public', 'CREATE') AS allowed");
    assert.equal(schema.rows[0].allowed, false);
    const databasePrivilege = await client.query("SELECT has_database_privilege(current_user, current_database(), 'CREATE') AS allowed");
    assert.equal(databasePrivilege.rows[0].allowed, false);
    const publicGrants = await client.query(`SELECT c.relname FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace,
      LATERAL aclexplode(c.relacl) acl WHERE n.nspname = 'public' AND acl.grantee = 0
      AND c.relname NOT IN ('spatial_ref_sys', 'geometry_columns', 'geography_columns')`);
    assert.equal(publicGrants.rowCount, 0);
    const migrationAccess = await client.query(`SELECT has_schema_privilege(current_user, 'drizzle', 'USAGE') AS allowed`);
    assert.equal(migrationAccess.rows[0].allowed, false);
    const settings = await client.query("SELECT require_visitor_login FROM app_settings WHERE singleton = true");
    assert.equal(settings.rowCount, 1);
    console.log(`${production ? "Production" : "Development"} database connection and restricted runtime permissions verified.`);
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => reportDatabaseError("Database check", error));
