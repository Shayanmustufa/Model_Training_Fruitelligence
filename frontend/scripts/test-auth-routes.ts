import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { Client } from "pg";
import { requireDevelopmentDatabaseUrl } from "./db-common";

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
  const adminPattern = [1, 2, 5, 8, 9, 6];
  const changedPattern = [1, 3, 5, 7, 9, 8];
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
    // Explicitly provision disposable fixtures through the owner development
    // connection. Public registration must never provision either identity.
    await client.query('INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, $2, $3, true)', [userId, "Fictional route visitor", email]);
    await client.query("INSERT INTO account (id, account_id, provider_id, user_id, password, updated_at) VALUES ($1, $2, 'credential', $2, $3, now())", [randomUUID(), userId, await hashPassword(password)]);
    const rejectedVisitor = await request("/api/auth/sign-in/email", "POST", { email, password, rememberMe: false });
    assert.equal(rejectedVisitor.response.status, 404);
    assert.equal(rejectedVisitor.body.code, "PUBLIC_AUTH_DISABLED");
    assert.equal((await client.query('SELECT id FROM session WHERE user_id=$1', [userId])).rows.length, 0);
    assert.ok((await request("/api/admin/settings")).response.status >= 400);
    assert.ok((await request("/api/admin/settings", "PATCH", { requireVisitorLogin: true })).response.status >= 400);
    const unauthenticatedAdmin = await request("/admin");
    assert.equal(unauthenticatedAdmin.response.status, 307);
    assert.equal(new URL(unauthenticatedAdmin.response.headers.get("location")!, origin).pathname, "/admin/login");

    assert.equal((await request("/login")).response.status, 200);
    const register = await request("/register");
    assert.equal(register.response.status, 200);
    const account = await request("/account");
    assert.equal(account.response.status, 307);
    assert.equal(new URL(account.response.headers.get("location")!, origin).pathname, "/login");
    for (const page of ["/forgot-password", "/reset-password", "/verify-email"]) {
      const result = await request(page);
      assert.equal(result.response.status, 307, `${page} must leave the retired public auth flow`);
      assert.equal(new URL(result.response.headers.get("location")!, origin).pathname, "/");
    }
    const blockedEndpoints: [string, string, object | undefined][] = [
      ["/api/auth/sign-up/email", "POST", { email, name: "Visitor", password }],
      ["/api/auth/request-password-reset", "POST", { email, redirectTo: origin }],
      ["/api/auth/reset-password", "POST", { token: "fake", newPassword: password }],
      ["/api/auth/send-verification-email", "POST", { email }],
      ["/api/auth/verify-email?token=fake", "GET", undefined],
      ["/api/auth/two-factor/enable", "POST", { password }],
    ];
    for (const [endpoint, method, input] of blockedEndpoints) {
      const result = await request(endpoint, method, input);
      assert.equal(result.response.status, 404, `${endpoint} must be unavailable`);
      assert.equal(result.body.code, "PUBLIC_AUTH_DISABLED");
    }

    assert.equal((await request("/api/account")).response.status, 401);
    const missingAgreement = await request("/api/auth/sign-in/social", "POST", { provider: "google", requestSignUp: true });
    assert.equal(missingAgreement.response.status, 404, "Google authentication is retired");
    const missingState = await request("/api/auth/callback/google?code=fake");
    assert.equal(missingState.response.status, 404);

    const [settings] = (await client.query<{ require_visitor_login: boolean }>("SELECT require_visitor_login FROM app_settings WHERE singleton=true")).rows;
    try {
      await client.query("UPDATE app_settings SET require_visitor_login=true WHERE singleton=true");
      assert.equal((await request("/")).response.status, 200, "An old login-required flag must not gate the homepage");
      assert.equal((await request("/api/profile")).response.status, 200, "An old login-required flag must not gate guest profiles");
      const sessionOnly = await request("/api/profile", "POST", {
        country: "Pakistan", storage_consent: false,
        raw_answers: { diabetes: "not_sure", hypertension: "no", anemia: "yes", constipation: null, weight_management: "no" },
      });
      assert.equal(sessionOnly.response.status, 200);
      assert.equal(sessionOnly.body.saved, false);
    } finally {
      await client.query("UPDATE app_settings SET require_visitor_login=$1 WHERE singleton=true", [settings.require_visitor_login]);
    }

    cookies.clear();
    await client.query('INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, $2, $3, true)', [adminId, "Fictional route administrator", adminEmail]);
    await client.query("INSERT INTO account (id, account_id, provider_id, user_id, password, updated_at) VALUES ($1, $2, 'credential', $2, $3, now())", [randomUUID(), adminId, await hashPassword(password)]);
    await client.query("INSERT INTO admin_accounts (user_id, enabled, pattern_hash) VALUES ($1, true, $2)", [adminId, await hashPassword(adminPattern.join("-"))]);
    assert.equal((await request("/api/auth/admin-pattern/sign-in", "POST", { email: adminEmail, pattern: adminPattern }, "https://attacker.example")).response.status, 403);
    assert.equal((await request("/api/auth/admin-pattern/sign-in", "POST", { email: adminEmail, pattern: adminPattern })).response.status, 200);
    assert.equal((await request("/api/auth/two-factor/enable", "POST", { password })).response.status, 404);
    const changedPatternResult = await request("/api/admin/settings", "PUT", { currentPattern: adminPattern, newPattern: changedPattern });
    assert.equal(changedPatternResult.response.status, 200);
    assert.equal(changedPatternResult.body.changed, true);
    cookies.clear();
    const oldPatternLogin = await request("/api/auth/admin-pattern/sign-in", "POST", { email: adminEmail, pattern: adminPattern });
    assert.equal(oldPatternLogin.response.status, 401);
    assert.equal(oldPatternLogin.body.code, "INVALID_ADMIN_PATTERN");
    assert.equal((await request("/api/auth/admin-pattern/sign-in", "POST", { email: adminEmail, pattern: changedPattern })).response.status, 200);
    assert.equal((await request("/api/admin/settings")).response.status, 200);
    const [before] = (await client.query<{ require_visitor_login: boolean; updated_at: Date; updated_by: string | null }>("SELECT require_visitor_login, updated_at, updated_by FROM app_settings WHERE singleton=true")).rows;
    assert.equal((await request("/api/admin/settings", "PATCH", { requireVisitorLogin: true }, "https://attacker.example")).response.status, 403);
    const changed = await request("/api/admin/settings", "PATCH", { requireVisitorLogin: !before.require_visitor_login });
    assert.equal(changed.response.status, 403);
    assert.equal(changed.body.code, "PUBLIC_AUTH_DISABLED");
    const [after] = (await client.query("SELECT require_visitor_login, updated_at, updated_by FROM app_settings WHERE singleton=true")).rows;
    assert.deepEqual(after, before, "Administrators cannot re-enable public login or mutate the saved flag");
    assert.equal((await request("/")).response.status, 200);
    assert.equal((await request("/api/auth/sign-out", "POST", {})).response.status, 200);
    assert.ok((await request("/api/admin/settings")).response.status >= 400, "Administrator logout must revoke access");
    console.log("Live development routes passed: username entry, raw email onboarding disabled, nonadmin rejection, unrestricted guest home/profile, administrator pattern change/sign-in/no-MFA/CSRF/logout, and immutable login settings.");
  } finally {
    await client.query('DELETE FROM "user" WHERE id=$1', [userId]);
    await client.query("DELETE FROM admin_audit_logs WHERE actor_user_id=$1", [adminId]);
    await client.query('DELETE FROM "user" WHERE id=$1', [adminId]);
    await client.query("DELETE FROM rate_limit WHERE key=$1", [`account-confirm:${userId}`]);
    await client.end();
  }
}

main().catch((error: unknown) => { console.error(error instanceof Error ? error.stack : "Live route check failed."); process.exitCode = 1; });
