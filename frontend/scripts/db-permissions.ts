import { Client, escapeLiteral } from "pg";
import { operationsRuntimeGrants } from "./operations-grants";
import { databaseUrl, requireDevelopmentDatabaseUrl, requireProductionDatabaseUrl, requireProductionRuntimeUrl, requireRuntimeUrl, reportDatabaseError } from "./db-common";

async function main() {
  const production = process.argv.includes("--production");
  if (process.argv.slice(2).some((arg) => arg !== "--production")) throw new Error("Unknown permission setup option.");
  const connectionString = production ? requireProductionDatabaseUrl() : requireDevelopmentDatabaseUrl();
  const runtime = databaseUrl(production ? requireProductionRuntimeUrl() : requireRuntimeUrl());
  const client = new Client({ connectionString, connectionTimeoutMillis: 10_000, statement_timeout: 15_000 });
  await client.connect();
  try {
    await client.query("BEGIN");
    const role = await client.query("SELECT 1 FROM pg_roles WHERE rolname = 'fyp_runtime'");
    if (!role.rowCount) {
      // SQL-created Neon roles do not inherit neon_superuser. Never log this statement.
      await client.query(`CREATE ROLE fyp_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD ${escapeLiteral(decodeURIComponent(runtime.password))}`);
    }
    const elevated = await client.query(`SELECT rolname FROM pg_roles WHERE rolname = 'fyp_runtime'
      AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)`);
    const memberships = await client.query(`SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.member WHERE r.rolname = 'fyp_runtime'`);
    if (elevated.rowCount || memberships.rowCount) throw new Error("Runtime role must have no elevated attributes or inherited roles.");
    await client.query(`
      REVOKE CREATE ON SCHEMA public FROM PUBLIC;
      REVOKE ALL ON SCHEMA public FROM fyp_runtime;
      GRANT USAGE ON SCHEMA public TO fyp_runtime;
      REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, fyp_runtime;
      REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, fyp_runtime;
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
        "user", "session", "account", "verification", "two_factor", "rate_limit",
        visitors, visitor_sessions, health_profiles, consents, scans, subscribers,
        workbench_submissions, workbench_images, workbench_image_chunks, workbench_pull_leases
        TO fyp_runtime;
      GRANT SELECT ON TABLE admin_accounts TO fyp_runtime;
      GRANT UPDATE (pattern_hash) ON TABLE admin_accounts TO fyp_runtime;
      GRANT SELECT, UPDATE ON TABLE app_settings TO fyp_runtime;
      GRANT SELECT, INSERT ON TABLE admin_audit_logs TO fyp_runtime;
    `);
    await client.query(operationsRuntimeGrants);
    await client.query("COMMIT");
    console.log("Restricted runtime grants applied; administrator membership and DDL remain owner-only.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => reportDatabaseError("Permission setup", error));
