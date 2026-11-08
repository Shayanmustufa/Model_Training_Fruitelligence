import { createHash } from "node:crypto";
import { Client } from "pg";
import { requireDevelopmentDatabaseUrl, reportDatabaseError } from "./db-common";

async function main() {
  const client = new Client({ connectionString: requireDevelopmentDatabaseUrl(), connectionTimeoutMillis: 10_000, statement_timeout: 15_000 });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(700000007)");
    const visitors = ["70000000-0000-4000-8000-000000000001", "70000000-0000-4000-8000-000000000002"];
    const sessions = ["71000000-0000-4000-8000-000000000001", "71000000-0000-4000-8000-000000000002"];
    for (const [index, id] of visitors.entries()) {
      const hash = createHash("sha256").update(`fictional-development-visitor-${index}`).digest("hex");
      const locale = index === 0 ? "en" : "ur";
      await client.query("INSERT INTO visitors (id, guest_token_hash, locale) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [id, hash, locale]);
      await client.query("INSERT INTO visitor_sessions (id, visitor_id, locale, environment) VALUES ($1, $2, $3, 'development') ON CONFLICT DO NOTHING", [sessions[index], id, locale]);
    }
    await client.query(`INSERT INTO health_profiles
      (visitor_id, country, diabetes, hypertension, anemia, constipation, weight_management, questionnaire_version)
      VALUES ($1, 'Pakistan', 'yes', 'no', 'not_sure', NULL, 'no', 'fictional-v1'),
      ($2, 'Pakistan', 'no', 'not_sure', 'no', 'yes', NULL, 'fictional-v1') ON CONFLICT DO NOTHING`, visitors);
    await client.query(`INSERT INTO consents (id, visitor_id, purpose, policy_version)
      VALUES ('72000000-0000-4000-8000-000000000001', $1, 'health_history', 'fictional-v1'),
      ('72000000-0000-4000-8000-000000000002', $2, 'health_history', 'fictional-v1') ON CONFLICT DO NOTHING`, visitors);
    await client.query(`INSERT INTO scans
      (id, visitor_id, visitor_session_id, request_id, capture_mode, fruit_type, variety, confidence, outcome) VALUES
      ('73000000-0000-4000-8000-000000000001', $1, $2, '74000000-0000-4000-8000-000000000001', 'upload', 'date', 'Aseel', 94.5, 'accepted'),
      ('73000000-0000-4000-8000-000000000002', $3, $4, '74000000-0000-4000-8000-000000000002', 'camera', 'apple', NULL, 91.2, 'accepted'),
      ('73000000-0000-4000-8000-000000000003', $1, $2, '74000000-0000-4000-8000-000000000003', 'camera', 'unknown', NULL, NULL, 'unrecognized')
      ON CONFLICT DO NOTHING`, [visitors[0], sessions[0], visitors[1], sessions[1]]);
    await client.query(`INSERT INTO subscribers (id, email, consent_version, source) VALUES
      ('75000000-0000-4000-8000-000000000001', 'grower-one@demo.example', 'fictional-v1', 'development-seed'),
      ('75000000-0000-4000-8000-000000000002', 'grower-two@demo.example', 'fictional-v1', 'development-seed') ON CONFLICT DO NOTHING`);
    await client.query("COMMIT");
    console.log("Fictional development records seeded; existing records preserved. No login accounts created.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => reportDatabaseError("Development seed", error));
