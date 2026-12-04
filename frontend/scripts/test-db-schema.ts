import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { operationsRuntimeGrants } from "./operations-grants";

const visitor1 = "80000000-0000-4000-8000-000000000001";
const visitor2 = "80000000-0000-4000-8000-000000000002";
const session1 = "81000000-0000-4000-8000-000000000001";
const request1 = "82000000-0000-4000-8000-000000000001";

async function main() {
  const client = new PGlite();
  const db = drizzle(client);
  async function rejectsSql(sql: string, code: string) {
    await assert.rejects(client.exec(sql), (error: unknown) => {
      assert.equal((error as { code?: string }).code, code);
      return true;
    });
  }
  async function count(table: string) {
    // All table names below are fixed test literals.
    const result = await client.query<{ total: number }>(`SELECT count(*)::int AS total FROM ${table}`);
    return result.rows[0].total;
  }
  try {
    await migrate(db, { migrationsFolder: "./drizzle" });
    await migrate(db, { migrationsFolder: "./drizzle" });
    await client.exec("CREATE ROLE fyp_runtime");
    await client.exec(operationsRuntimeGrants);
    await client.exec("SET ROLE fyp_runtime");
    await client.exec(`
      INSERT INTO geofencing_preview_workspaces (id, revision, snapshot) VALUES ('preview', 3, '{"revision":3,"zones":[],"plantings":[],"crops":[]}');
      INSERT INTO geofencing_preview_workspaces (id, revision, snapshot) VALUES ('preview', 0, '{"revision":0}') ON CONFLICT (id) DO NOTHING;
      BEGIN;
      SELECT revision FROM geofencing_preview_workspaces WHERE id = 'preview' FOR UPDATE;
      UPDATE geofencing_preview_workspaces SET revision = 4, snapshot = jsonb_set(snapshot, '{revision}', '4') WHERE id = 'preview' AND revision = 3;
      COMMIT;
    `);
    const geofencing = await client.query("SELECT revision, snapshot FROM geofencing_preview_workspaces");
    assert.deepEqual(geofencing.rows, [{ revision: 4, snapshot: { revision: 4, zones: [], plantings: [], crops: [] } }]);
    await rejectsSql("UPDATE geofencing_preview_workspaces SET revision = 5", "23514");
    await rejectsSql("UPDATE geofencing_preview_workspaces SET id = 'elsewhere'", "42501");
    await rejectsSql("DELETE FROM geofencing_preview_workspaces", "42501");
    await client.exec("RESET ROLE");
    const settings = await client.query("SELECT singleton, require_visitor_login FROM app_settings");
    assert.deepEqual(settings.rows, [{ singleton: true, require_visitor_login: false }]);
    await rejectsSql("INSERT INTO app_settings (singleton) VALUES (false)", "23514");
    await rejectsSql("INSERT INTO visitors DEFAULT VALUES", "23514");
    await rejectsSql("INSERT INTO visitors (guest_token_hash) VALUES ('not-a-hash')", "23514");
    await client.exec(`
      INSERT INTO visitors (id, guest_token_hash, locale) VALUES
      ('${visitor1}', '${"a".repeat(64)}', 'en'), ('${visitor2}', '${"b".repeat(64)}', 'ur');
      INSERT INTO visitor_sessions (id, visitor_id, environment) VALUES ('${session1}', '${visitor1}', 'development');
      INSERT INTO health_profiles (visitor_id, diabetes, hypertension, anemia, questionnaire_version)
      VALUES ('${visitor1}', 'yes', 'no', 'not_sure', 'test-v1');
      INSERT INTO consents (visitor_id, purpose, policy_version) VALUES ('${visitor1}', 'health_history', 'test-v1');
    `);
    const profile = await client.query("SELECT diabetes, hypertension, anemia, constipation FROM health_profiles");
    assert.deepEqual(profile.rows[0], { diabetes: "yes", hypertension: "no", anemia: "not_sure", constipation: null });
    await rejectsSql("UPDATE health_profiles SET diabetes = 'maybe'", "22P02");
    await rejectsSql(`INSERT INTO consents (visitor_id, purpose, policy_version) VALUES ('${visitor1}', 'health_history', 'test-v2')`, "23505");
    await client.exec(`UPDATE consents SET withdrawn_at = now();
      INSERT INTO consents (visitor_id, purpose, policy_version) VALUES ('${visitor1}', 'health_history', 'test-v2');`);
    assert.equal(await count("consents"), 2);
    const insertScan = `INSERT INTO scans (visitor_id, visitor_session_id, request_id, capture_mode, fruit_type, variety, confidence, outcome)
      VALUES ('${visitor1}', '${session1}', '${request1}', 'upload', 'date', 'Aseel', 94.5, 'accepted')`;
    await client.exec(insertScan);
    await rejectsSql(insertScan, "23505");
    await client.exec(`${insertScan} ON CONFLICT (request_id) DO NOTHING`);
    assert.equal(await count("scans"), 1);
    await rejectsSql(`INSERT INTO scans (visitor_id, visitor_session_id, request_id, capture_mode, fruit_type, outcome)
      VALUES ('${visitor2}', '${session1}', '82000000-0000-4000-8000-000000000002', 'camera', 'unknown', 'unrecognized')`, "23503");
    await rejectsSql("UPDATE scans SET confidence = 101", "23514");
    await rejectsSql("UPDATE scans SET confidence = 'NaN'::float8", "23514");
    await client.exec(`INSERT INTO subscribers (email, consent_version, source) VALUES ('sample@demo.example', 'test-v1', 'schema-test');
      INSERT INTO admin_audit_logs (action, target_type, target_id, outcome) VALUES ('visitor.delete', 'visitor', '${visitor1}', 'success');`);
    await rejectsSql("INSERT INTO subscribers (email, consent_version, source) VALUES (' Sample@demo.example ', 'test-v1', 'schema-test')", "23514");
    await rejectsSql("INSERT INTO subscribers (email, consent_version, source) VALUES ('sample@demo.example', 'test-v1', 'schema-test')", "23505");
    await client.query("DELETE FROM visitors WHERE id = $1", [visitor1]);
    for (const table of ["health_profiles", "visitor_sessions", "consents", "scans"]) assert.equal(await count(table), 0);
    for (const table of ["visitors", "subscribers", "admin_audit_logs"]) assert.equal(await count(table), 1);
    await client.exec(`INSERT INTO "user" (id, name, email) VALUES ('fictional-account', 'Fictional account', 'account@demo.example');`);
    await rejectsSql(`INSERT INTO visitors (user_id, guest_token_hash) VALUES ('fictional-account', '${"c".repeat(64)}')`, "23514");
    await client.exec(`INSERT INTO visitors (user_id) VALUES ('fictional-account');
      DELETE FROM "user" WHERE id = 'fictional-account';`);
    assert.equal(await count("visitors"), 1);
    console.log("Clean migrations, repeat migration, answer fidelity, identity, consent, scan ownership/deduplication, and erasure checks passed.");
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
