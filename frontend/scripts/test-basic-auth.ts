import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createAuth, type AuthDatabase } from "../src/lib/auth/config";
import { createRegistrationHandler } from "../src/lib/auth/registration";
import { stripSessionSecrets } from "../src/lib/auth/http";
import { STORAGE_POLICY_VERSION, PUBLIC_AUTH_RESTORED_AT } from "../src/lib/auth/policy";
import { createAccessGuards } from "../src/lib/auth/access-core";
import * as authSchema from "../src/lib/db/auth-schema";
import * as appSchema from "../src/lib/db/schema";

const origin = "http://localhost:3000";
const password = "A strong test password 123";
let address = 0;
class Browser {
  cookies = new Map<string, string>();
  ip = `192.0.2.${++address}`;
  headers() { return new Headers({ origin, "content-type": "application/json", "x-forwarded-for": this.ip, cookie: [...this.cookies].map(([key, value]) => `${key}=${value}`).join("; ") }); }
  capture(response: Response) {
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";")[0]; const index = pair.indexOf("=");
      if (!pair.slice(index + 1) || /max-age=0(?:;|$)/i.test(cookie)) this.cookies.delete(pair.slice(0, index));
      else this.cookies.set(pair.slice(0, index), pair.slice(index + 1));
    }
  }
}
async function main() {
  const client = new PGlite();
  const database = drizzle(client, { schema: { ...authSchema, ...appSchema } });
  const db = database as unknown as AuthDatabase;
  const auth = createAuth({ db, baseURL: origin, secret: randomBytes(48).toString("base64url") });
  const register = createRegistrationHandler({ getAuth: () => auth, getDb: () => db, baseURL: () => origin });
  const guards = createAccessGuards({ db, getAuth: () => auth });
  async function request(browser: Browser, path: string, body?: object) {
    const response = await auth.handler(new Request(`${origin}/api/auth/${path}`, { method: body ? "POST" : "GET", headers: browser.headers(), body: body ? JSON.stringify(body) : undefined }));
    browser.capture(response); return response;
  }
  const registration = (username: string) => ({ username, password, storageConsent: true, policyVersion: STORAGE_POLICY_VERSION, locale: "ur" });
  function signup(browser: Browser, username: string, extra: object = {}) {
    return register(new Request(`${origin}/api/auth/register`, { method: "POST", headers: browser.headers(), body: JSON.stringify({ ...registration(username), ...extra }) }));
  }
  async function signin(browser: Browser, username = "basic_user", secret = password) { return request(browser, "sign-in/username", { username, password: secret }); }
  try {
    await migrate(database, { migrationsFolder: "./drizzle" });
    const browser = new Browser();
    for (const username of ["admin", "ADMIN", "MixedCase", "ab", "with.dot", "has space"]) assert.equal((await signup(browser, username)).status, 400);
    assert.equal((await signup(browser, "no_consent", { storageConsent: false })).status, 400);
    assert.equal((await signup(browser, "old_policy", { policyVersion: "old" })).status, 400);
    assert.equal((await signup(browser, "injection", { role: "admin" })).status, 400);
    assert.equal((await signup(browser, "injection", { email: "claimed@example.com" })).status, 400);
    const cross = browser.headers(); cross.set("origin", "https://attacker.example");
    assert.equal((await register(new Request(`${origin}/api/auth/register`, { method: "POST", headers: cross, body: JSON.stringify(registration("cross_site")) }))).status, 403);
    assert.equal((await request(browser, "sign-up/email", { name: "Bad", email: "bad@example.com", username: "bypass", password, storageConsent: true })).status, 404);
    assert.equal((await request(browser, "sign-in/social", { provider: "google" })).status, 404);
    assert.equal((await request(browser, "update-user", { username: "changed_name" })).status, 404);
    assert.equal((await request(browser, "change-password", { currentPassword: password, newPassword: password })).status, 404);
    const created = await signup(browser, "basic_user");
    assert.equal(created.status, 201); assert.deepEqual(await created.json(), { ok: true });
    assert.equal(browser.cookies.size, 0);
    const user = (await client.query<{ id: string; email: string; email_verified: boolean }>('SELECT id,email,email_verified FROM "user" WHERE username=$1', ["basic_user"])).rows[0];
    assert.match(user.email, /@accounts\.invalid$/); assert.equal(user.email_verified, false);
    const credential = (await client.query<{ password: string }>('SELECT password FROM account WHERE user_id=$1', [user.id])).rows[0];
    assert.notEqual(credential.password, password); assert.ok(credential.password.length > 64);
    assert.equal((await client.query("SELECT * FROM visitors WHERE user_id=$1 AND locale='ur'", [user.id])).rows.length, 1);
    assert.equal((await client.query("SELECT * FROM consents")).rows.length, 1);
    assert.equal((await client.query("SELECT * FROM admin_accounts")).rows.length, 0);
    assert.equal((await signup(new Browser(), "basic_user")).status, 409);
    // Unique constraint is authoritative even for a non-HTTP concurrent writer.
    await assert.rejects(() => client.query('INSERT INTO "user" (id,name,email,email_verified,username) VALUES ($1,$2,$3,false,$4)', ["case", "case", "case@accounts.invalid", "BASIC_USER"]));
    const concurrent = await Promise.all([signup(new Browser(), "race_user"), signup(new Browser(), "race_user")]);
    assert.deepEqual(concurrent.map((r) => r.status).sort(), [201, 409]);
    assert.equal((await client.query('SELECT * FROM "user" WHERE username=$1', ["race_user"])).rows.length, 1);
    // A consent failure occurs after user creation but before credential insert;
    // every registration row must roll back in the real library transaction.
    await client.exec("CREATE FUNCTION fail_consent() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture consent failure'; END $$; CREATE TRIGGER fail_consent BEFORE INSERT ON consents FOR EACH ROW EXECUTE FUNCTION fail_consent();");
    assert.equal((await signup(new Browser(), "rollback_user")).status, 503);
    assert.equal((await client.query('SELECT * FROM "user" WHERE username=$1', ["rollback_user"])).rows.length, 0);
    await client.exec("DROP TRIGGER fail_consent ON consents; DROP FUNCTION fail_consent();");
    const limited = new Browser();
    for (let i = 0; i < 5; i++) assert.equal((await signup(limited, `limited_${i}`)).status, 201);
    assert.equal((await signup(limited, "limited_6")).status, 429);
    assert.equal((await signin(browser, "basic_user", "wrong password")).status, 401);
    const signedIn = await signin(browser, "BASIC_USER");
    assert.equal(signedIn.status, 200);
    const publicResult = stripSessionSecrets(await signedIn.json()) as { token?: string; user: Record<string, unknown> };
    assert.equal(publicResult.token, undefined); assert.equal(publicResult.user.email, undefined);
    assert.ok(await guards.getCurrentAccount(browser.headers()));
    await assert.rejects(() => guards.getAdminAccess(browser.headers()));
    const second = new Browser(); assert.equal((await signin(second)).status, 200);
    await assert.rejects(() => auth.api.changePassword({ headers: browser.headers(), body: { currentPassword: "incorrect current password", newPassword: "A changed test password 456", revokeOtherSessions: true } }));
    const change = await auth.api.changePassword({ headers: browser.headers(), body: { currentPassword: password, newPassword: "A changed test password 456", revokeOtherSessions: true }, asResponse: true });
    browser.capture(change); assert.equal(change.status, 200);
    assert.ok(await guards.getCurrentAccount(browser.headers()), "the rotated current session remains valid");
    assert.equal(await guards.getCurrentAccount(second.headers()), null);
    assert.equal((await signin(new Browser())).status, 401);
    assert.equal((await signin(new Browser(), "basic_user", "A changed test password 456")).status, 200);
    const failures = new Browser();
    for (let i = 0; i < 5; i++) assert.equal((await signin(failures, "missing_user")).status, 401);
    assert.equal((await signin(failures, "missing_user")).status, 429);
    // Public absolute deadline and transition reject otherwise valid tokens.
    await client.query('UPDATE session SET created_at=$1,expires_at=$2 WHERE user_id=$3', [new Date(Date.now() - 9 * 3600_000), new Date(Date.now() + 3600_000), user.id]);
    assert.equal(await guards.getCurrentAccount(browser.headers()), null);
    const fresh = new Browser(); assert.equal((await signin(fresh, "basic_user", "A changed test password 456")).status, 200);
    await client.query('UPDATE session SET created_at=$1 WHERE user_id=$2', [new Date(PUBLIC_AUTH_RESTORED_AT.getTime() - 1), user.id]);
    assert.equal((await request(fresh, "get-session")).status, 401);
    const logout = new Browser(); assert.equal((await signin(logout, "basic_user", "A changed test password 456")).status, 200);
    assert.equal((await request(logout, "sign-out", {})).status, 200); assert.equal(await guards.getCurrentAccount(logout.headers()), null);
    console.log("PASS basic accounts: migrated constraints, concurrent signup, atomic rollback, consent/CSRF/injection, real password login/change/revocation, throttling, public privacy, deadlines and logout.");
  } finally { await client.close(); }
}
const watchdog = setTimeout(() => { console.error("Basic authentication integration timed out before completion."); process.exit(1); }, 90_000);
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => clearTimeout(watchdog));
