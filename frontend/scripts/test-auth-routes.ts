import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { Client } from "pg";
import { requireDevelopmentDatabaseUrl } from "./db-common";

function authenticatorCode(uri: string) {
  const params = new URL(uri).searchParams;
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const character of (params.get("secret") ?? "").replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(character).toString(2).padStart(5, "0");
  const bytes: number[] = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) bytes.push(parseInt(bits.slice(index, index + 8), 2));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", Buffer.from(bytes)).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  return ((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
}

/** Opt-in live HTTP check using a disposable verified fixture on development. */
async function main() {
  const origin = process.env.TEST_APP_URL ?? "http://localhost:3000";
  if (!/^http:\/\/localhost:\d+$/.test(origin)) throw new Error("TEST_APP_URL must be a localhost origin.");
  const client = new Client({ connectionString: requireDevelopmentDatabaseUrl(), connectionTimeoutMillis: 10_000 });
  const userId = randomUUID();
  const adminId = randomUUID();
  const email = `phase8-${userId}@demo.example`;
  const adminEmail = `phase8-admin-${adminId}@demo.example`;
  const password = `Test!${randomBytes(24).toString("base64url")}`;
  const cookies = new Map<string, string>();
  await client.connect();
  async function request(path: string, method = "GET", input?: object, requestOrigin = origin) {
    const response = await fetch(`${origin}${path}`, {
      method, redirect: "manual",
      headers: { Origin: requestOrigin, Cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join("; "), ...(input ? { "Content-Type": "application/json" } : {}) },
      body: input ? JSON.stringify(input) : undefined,
    });
    for (const header of response.headers.getSetCookie()) {
      const [pair] = header.split(";");
      const split = pair.indexOf("=");
      if (split < 0) continue;
      if (!pair.slice(split + 1) || /Max-Age=0/i.test(header)) cookies.delete(pair.slice(0, split));
      else cookies.set(pair.slice(0, split), pair.slice(split + 1));
    }
    const body = await response.json().catch(() => ({})) as Record<string, unknown>;
    return { response, body };
  }
  try {
    await client.query('INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, $2, $3, true)', [userId, "Fictional route visitor", email]);
    await client.query("INSERT INTO account (id, account_id, provider_id, user_id, password, updated_at) VALUES ($1, $2, 'credential', $2, $3, now())", [randomUUID(), userId, await hashPassword(password)]);
    await client.query("INSERT INTO visitors (user_id, locale) VALUES ($1, 'en')", [userId]);
    await client.query("INSERT INTO consents (visitor_id, purpose, policy_version) SELECT id, 'health_history', 'health-history-v1' FROM visitors WHERE user_id=$1", [userId]);
    assert.equal((await request("/api/auth/sign-in/email", "POST", { email, password, rememberMe: false })).response.status, 200);
    assert.equal((await request("/api/account")).body.hasStorageConsent, true);
    assert.equal((await request("/api/admin/settings")).response.status, 403);
    assert.equal((await request("/api/account/consent", "DELETE", { password }, "https://attacker.example")).response.status, 403);
    assert.equal((await request("/api/account/consent", "DELETE", { password: "wrong" })).response.status, 403);
    assert.equal((await request("/api/account/consent", "DELETE", { password })).response.status, 200);
    assert.equal((await request("/api/account")).body.hasStorageConsent, false);
    assert.equal((await request("/")).response.status, 307);
    assert.equal((await request("/api/account/consent", "POST", { accepted: true, policyVersion: "health-history-v1" })).response.status, 200);
    assert.equal((await request("/api/account")).body.hasStorageConsent, true);
    assert.equal((await request("/api/account", "DELETE", { password })).response.status, 200);
    assert.equal((await request("/api/account")).response.status, 401);
    const [erasure] = (await client.query<{ total: string }>("SELECT count(*)::text AS total FROM visitors WHERE user_id=$1", [userId])).rows;
    assert.equal(erasure.total, "0");
    const [settings] = (await client.query<{ require_visitor_login: boolean }>("SELECT require_visitor_login FROM app_settings WHERE singleton=true")).rows;
    try {
      await client.query("UPDATE app_settings SET require_visitor_login=true WHERE singleton=true");
      const home = await request("/");
      assert.equal(home.response.status, 307);
      assert.ok(home.response.headers.get("location")?.includes("/login"));
      const classify = await request("/api/classify", "POST");
      assert.equal(classify.response.status, 401);
    } finally {
      await client.query("UPDATE app_settings SET require_visitor_login=$1 WHERE singleton=true", [settings.require_visitor_login]);
    }
    cookies.clear();
    await client.query('INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, $2, $3, true)', [adminId, "Fictional route administrator", adminEmail]);
    await client.query("INSERT INTO account (id, account_id, provider_id, user_id, password, updated_at) VALUES ($1, $2, 'credential', $2, $3, now())", [randomUUID(), adminId, await hashPassword(password)]);
    await client.query("INSERT INTO admin_accounts (user_id, enabled) VALUES ($1, true)", [adminId]);
    assert.equal((await request("/api/auth/sign-in/email", "POST", { email: adminEmail, password, rememberMe: false })).response.status, 200);
    if (process.env.ADMIN_MFA_REQUIRED === "true") {
      assert.equal((await request("/api/admin/settings")).response.status, 403);
      const enrollment = await request("/api/auth/two-factor/enable", "POST", { password });
      assert.equal(enrollment.response.status, 200);
      assert.equal(typeof enrollment.body.totpURI, "string");
      assert.equal((await request("/api/auth/two-factor/verify-totp", "POST", { code: authenticatorCode(enrollment.body.totpURI as string), trustDevice: false })).response.status, 200);
    }
    assert.equal((await request("/api/admin/settings")).response.status, 200);
    const [before] = (await client.query<{ require_visitor_login: boolean; updated_at: Date; updated_by: string | null }>("SELECT require_visitor_login, updated_at, updated_by FROM app_settings WHERE singleton=true")).rows;
    try {
      const changed = await request("/api/admin/settings", "PATCH", { requireVisitorLogin: true });
      assert.equal(changed.response.status, 200);
      assert.equal(changed.body.requireVisitorLogin, true);
      assert.equal((await fetch(`${origin}/`, { redirect: "manual" })).status, 307);
      const restored = await request("/api/admin/settings", "PATCH", { requireVisitorLogin: before.require_visitor_login });
      assert.equal(restored.response.status, 200);
      assert.equal(restored.body.requireVisitorLogin, before.require_visitor_login);
    } finally {
      await client.query("UPDATE app_settings SET require_visitor_login=$1, updated_at=$2, updated_by=$3 WHERE singleton=true", [before.require_visitor_login, before.updated_at, before.updated_by]);
    }
    console.log("Live development routes passed: account consent/deletion, guest gating, configured admin access, and audited access-switch updates.");
  } finally {
    await client.query('DELETE FROM "user" WHERE id=$1', [userId]);
    await client.query("DELETE FROM admin_audit_logs WHERE actor_user_id=$1", [adminId]);
    await client.query('DELETE FROM "user" WHERE id=$1', [adminId]);
    await client.query("DELETE FROM rate_limit WHERE key=$1", [`account-confirm:${userId}`]);
    await client.end();
  }
}

main().catch((error: unknown) => { console.error(error instanceof Error ? error.stack : "Live route check failed."); process.exitCode = 1; });
