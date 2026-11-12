import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createAuth, type AuthDatabase } from "../src/lib/auth/config";
import { PUBLIC_AUTH_RESTORED_AT, STORAGE_POLICY_VERSION } from "../src/lib/auth/policy";
import * as authSchema from "../src/lib/db/auth-schema";
import { createAccessGuards } from "../src/lib/auth/access-core";
import * as appSchema from "../src/lib/db/schema";

const origin = "http://localhost:3000";
let browserId = 0;
class Browser {
  cookies = new Map<string, string>();
  address = `192.0.2.${++browserId}`;
  headers() { return new Headers({ origin, "content-type": "application/json", "x-forwarded-for": this.address, cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ") }); }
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
  const makeAuth = (configured = true) => createAuth({ db, baseURL: origin, secret: randomBytes(48).toString("base64url"),
    google: configured ? { clientId: "test-client.apps.googleusercontent.com", clientSecret: "fictional-secret" } : undefined,
    sendMail: async () => { assert.fail("Google signup must not send email"); },
    ensureEmailConfigured: () => { throw new Error("No SMTP in test"); },
  });
  const auth = makeAuth();
  async function request(browser: Browser, path: string, body?: object, instance = auth) {
    const response = await instance.handler(new Request(new URL(path, `${origin}/api/auth/`), { method: body ? "POST" : "GET", headers: browser.headers(), body: body ? JSON.stringify(body) : undefined }));
    browser.capture(response);
    return response;
  }
  const consent = { storageConsent: true, policyVersion: STORAGE_POLICY_VERSION, locale: "ur" };
  async function start(browser: Browser, requestSignUp = true, extra: object = {}) {
    const response = await request(browser, "sign-in/social", { provider: "google", disableRedirect: true, requestSignUp, additionalData: consent, callbackURL: "/account", errorCallbackURL: "/login", ...extra });
    return { response, data: await response.json() as { url?: string; code?: string } };
  }
  // Stub the provider transport inside the installed provider object, preserving
  // Better Auth's real state, cookie checks, account binding, hooks and DB flow.
  const context = await auth.$context;
  const provider = context.socialProviders.find((p) => p.id === "google")!;
  let identity = { email: "google@demo.example", sub: "google-subject", emailVerified: true };
  let failExchange = false;
  const codeIdentities = new Map<string, typeof identity>();
  provider.validateAuthorizationCode = async ({ code }) => {
    if (failExchange) throw new Error("Simulated code exchange failure");
    return { accessToken: code, scopes: ["openid", "email", "profile"] };
  };
  provider.getUserInfo = async (tokens) => {
    const profile = codeIdentities.get(tokens.accessToken!) ?? identity;
    return { user: { email: profile.email, name: "Test Google visitor", emailVerified: profile.emailVerified }, data: { sub: profile.sub } };
  };
  async function callback(browser: Browser, url: string, extra = "", code = "test-code") {
    const state = new URL(url).searchParams.get("state");
    assert.ok(state);
    return request(browser, `callback/google?state=${encodeURIComponent(state)}&code=${encodeURIComponent(code)}${extra}`);
  }
  try {
    await migrate(database, { migrationsFolder: "./drizzle" });
    const absent = await request(new Browser(), "sign-in/social", { provider: "google" }, makeAuth(false));
    assert.equal(absent.status, 503);
    assert.equal((await absent.json()).code, "GOOGLE_UNAVAILABLE");
    for (const data of [{}, { ...consent, storageConsent: false }, { ...consent, policyVersion: "old" }, { ...consent, locale: "xx" }]) {
      assert.ok((await start(new Browser(), true, { additionalData: data })).response.status >= 400);
    }
    assert.ok((await start(new Browser(), true, { idToken: { token: "untrusted" } })).response.status >= 400);
    const browser = new Browser();
    const begun = await start(browser);
    assert.equal(begun.response.status, 200);
    assert.equal(new URL(begun.data.url!).hostname, "accounts.google.com");
    const done = await callback(browser, begun.data.url!);
    assert.equal(done.status, 302);
    assert.equal(done.headers.get("location"), "/account");
    const [created] = (await client.query<{ id: string; email_verified: boolean }>('SELECT id,email_verified FROM "user" WHERE email=$1', [identity.email])).rows;
    assert.ok(created?.email_verified);
    assert.equal((await client.query("SELECT * FROM visitors WHERE user_id=$1 AND locale='ur'", [created.id])).rows.length, 1);
    assert.equal((await client.query("SELECT * FROM consents")).rows.length, 1);
    assert.equal((await client.query("SELECT * FROM admin_accounts")).rows.length, 0);
    const guards = createAccessGuards({ db, getAuth: () => auth });
    assert.equal((await request(browser, "get-session")).status, 200);
    assert.ok(await guards.getCurrentAccount(browser.headers()));
    await assert.rejects(() => guards.getAdminAccess(browser.headers()), "Google signup grants no administrator membership");
    // An old Google session cannot bypass restoration through a raw auth read.
    await client.query('UPDATE session SET created_at=$1 WHERE user_id=$2', [new Date(PUBLIC_AUTH_RESTORED_AT.getTime() - 1), created.id]);
    assert.equal((await request(browser, "get-session")).status, 401);
    assert.equal(await guards.getCurrentAccount(browser.headers()), null);
    await client.query('UPDATE session SET created_at=now() WHERE user_id=$1', [created.id]);
    assert.ok((await (await request(browser, "get-session")).json()).user);
    // Replaying a consumed state, or presenting it without its browser cookie, fails.
    assert.notEqual((await callback(browser, begun.data.url!)).headers.get("location"), "/account");
    const csrf = await start(new Browser());
    assert.notEqual((await callback(new Browser(), csrf.data.url!)).headers.get("location"), "/account");
    const missing = await request(new Browser(), "callback/google?code=test-code");
    assert.match(missing.headers.get("location")!, /state_not_found/);
    const tampered = new Browser(); const tamperedStart = await start(tampered);
    const nonce = new URL(tamperedStart.data.url!).searchParams.get("state")!;
    const badState = await request(tampered, `callback/google?state=${nonce}changed&code=test-code`);
    assert.notEqual(badState.headers.get("location"), "/account");
    const expired = new Browser(); const expiredStart = await start(expired);
    const expiredNonce = new URL(expiredStart.data.url!).searchParams.get("state")!;
    await client.query("UPDATE verification SET value=(value::jsonb || jsonb_build_object('expiresAt',0))::text,expires_at=now()-interval '1 second' WHERE identifier=$1", [`auth-state:${expiredNonce}`]);
    assert.notEqual((await callback(expired, expiredStart.data.url!)).headers.get("location"), "/account");
    // Model a state issued by an older handler without server-bound agreement:
    // the valid browser nonce alone must not provision or issue a session.
    const unbound = new Browser(); const unboundStart = await start(unbound);
    const unboundNonce = new URL(unboundStart.data.url!).searchParams.get("state")!;
    await client.query("UPDATE verification SET value=(value::jsonb - 'serverContext')::text WHERE identifier=$1", [`auth-state:${unboundNonce}`]);
    assert.notEqual((await callback(unbound, unboundStart.data.url!)).headers.get("location"), "/account");
    const foreign = await start(new Browser(), true, { callbackURL: "https://attacker.example/account" });
    assert.ok(foreign.response.status >= 400, "Trusted origins reject foreign return URLs");
    // A repeated signup/login must never silently restore withdrawn consent.
    await client.query("DELETE FROM visitors WHERE user_id=$1", [created.id]);
    const again = new Browser(); const againStart = await start(again);
    assert.equal((await callback(again, againStart.data.url!)).headers.get("location"), "/account");
    assert.equal((await client.query("SELECT * FROM visitors WHERE user_id=$1", [created.id])).rows.length, 0);
    // Missing signup intent is rejected at entry, even with forged server context.
    assert.equal((await start(new Browser(), false, { additionalData: { ...consent, serverContext: { storageConsent: STORAGE_POLICY_VERSION } } })).response.status, 400);
    identity = { email: "failed-storage@demo.example", sub: "failed-storage", emailVerified: true };
    await client.exec("CREATE FUNCTION reject_test_consent() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'simulated storage failure'; END $$ LANGUAGE plpgsql; CREATE TRIGGER reject_test_consent BEFORE INSERT ON consents FOR EACH ROW EXECUTE FUNCTION reject_test_consent();");
    const storage = new Browser(); const storageStart = await start(storage);
    assert.notEqual((await callback(storage, storageStart.data.url!)).headers.get("location"), "/account");
    assert.equal((await client.query('SELECT * FROM "user" WHERE email=$1', [identity.email])).rows.length, 0, "Failed consent provisioning cleans up the newly created auth identity");
    assert.equal((await client.query('SELECT * FROM session s JOIN "user" u ON u.id=s.user_id WHERE u.email=$1', [identity.email])).rows.length, 0);
    assert.equal((await client.query('SELECT * FROM visitors v JOIN "user" u ON u.id=v.user_id WHERE u.email=$1', [identity.email])).rows.length, 0);
    await client.exec("DROP TRIGGER reject_test_consent ON consents; DROP FUNCTION reject_test_consent();");
    const retried = new Browser(); const retriedStart = await start(retried);
    assert.equal((await callback(retried, retriedStart.data.url!)).headers.get("location"), "/account", "A failed signup can be retried");
    // Concurrent first callbacks must retain one identity and one consent. A
    // uniqueness loser may retry through the same unified entry, without cleanup
    // deleting an identity already used by the successful callback.
    identity = { email: "parallel@demo.example", sub: "parallel", emailVerified: true };
    const parallelA = new Browser(); const parallelB = new Browser();
    const startA = await start(parallelA); const startB = await start(parallelB);
    const parallel = await Promise.all([callback(parallelA, startA.data.url!), callback(parallelB, startB.data.url!)]);
    assert.ok(parallel.some((response) => response.headers.get("location") === "/account"));
    const parallelUsers = (await client.query<{id: string}>('SELECT id FROM "user" WHERE email=$1', [identity.email])).rows;
    assert.equal(parallelUsers.length, 1);
    assert.equal((await client.query('SELECT c.id FROM consents c JOIN visitors v ON v.id=c.visitor_id WHERE v.user_id=$1', [parallelUsers[0].id])).rows.length, 1);
    assert.ok((await client.query('SELECT id FROM session WHERE user_id=$1', [parallelUsers[0].id])).rows.length >= 1);
    const parallelRetry = new Browser(); const retryStart = await start(parallelRetry);
    assert.equal((await callback(parallelRetry, retryStart.data.url!)).headers.get("location"), "/account");
    // Provider-sub binding is serialized even if its email changes between
    // concurrent provider responses. The losing new user/consent must roll back.
    codeIdentities.set("subject-race-a", { email: "subject-a@demo.example", sub: "one-shared-sub", emailVerified: true });
    codeIdentities.set("subject-race-b", { email: "subject-b@demo.example", sub: "one-shared-sub", emailVerified: true });
    const subjectA = new Browser(); const subjectB = new Browser();
    const subjectStartA = await start(subjectA); const subjectStartB = await start(subjectB);
    const subjectResults = await Promise.all([
      callback(subjectA, subjectStartA.data.url!, "", "subject-race-a"),
      callback(subjectB, subjectStartB.data.url!, "", "subject-race-b"),
    ]);
    assert.ok(subjectResults.some((response) => response.headers.get("location") === "/account"));
    const bindings = (await client.query<{user_id: string}>("SELECT user_id FROM account WHERE provider_id='google' AND account_id='one-shared-sub'")).rows;
    assert.equal(bindings.length, 1, "Exactly one provider-sub binding survives concurrent callbacks");
    assert.equal((await client.query('SELECT id FROM "user" WHERE email IN ($1,$2)', ["subject-a@demo.example", "subject-b@demo.example"])).rows.length, 1, "A rejected new identity is atomically rolled back");
    assert.equal((await client.query('SELECT c.id FROM consents c JOIN visitors v ON v.id=c.visitor_id WHERE v.user_id=$1', [bindings[0].user_id])).rows.length, 1);
    assert.ok((await client.query('SELECT id FROM session WHERE user_id=$1', [bindings[0].user_id])).rows.length >= 1);
    // Provider denial and exchange failure return to the local form without creating users.
    const denied = new Browser(); const deniedStart = await start(denied);
    const deniedResponse = await callback(denied, deniedStart.data.url!, "&error=access_denied");
    assert.match(deniedResponse.headers.get("location")!, /error=access_denied/);
    failExchange = true;
    const failed = new Browser(); const failedStart = await start(failed);
    assert.notEqual((await callback(failed, failedStart.data.url!)).headers.get("location"), "/account");
    failExchange = false;
    identity = { email: "unverified@demo.example", sub: "unverified", emailVerified: false };
    const unverified = new Browser(); const unverifiedStart = await start(unverified);
    assert.notEqual((await callback(unverified, unverifiedStart.data.url!)).headers.get("location"), "/account");
    assert.equal((await client.query('SELECT * FROM "user" WHERE email=$1', [identity.email])).rows.length, 0);
    // Provider verification is checked on existing Google logins too.
    identity = { email: "parallel@demo.example", sub: "parallel", emailVerified: false };
    const downgraded = new Browser(); const downgradedStart = await start(downgraded);
    assert.notEqual((await callback(downgraded, downgradedStart.data.url!)).headers.get("location"), "/account");
    // A verified Google email does not auto-link an existing password/admin identity.
    const existingId = crypto.randomUUID();
    await client.query('INSERT INTO "user" (id,name,email,email_verified,created_at,updated_at) VALUES ($1,$2,$3,true,now(),now())', [existingId, "Existing visitor", "existing@demo.example"]);
    identity = { email: "existing@demo.example", sub: "different-subject", emailVerified: true };
    const collision = new Browser(); const collisionStart = await start(collision);
    assert.notEqual((await callback(collision, collisionStart.data.url!)).headers.get("location"), "/account");
    assert.equal((await client.query('SELECT * FROM account WHERE user_id=$1', [existingId])).rows.length, 0);
    // An old Google-linked administrator must still use administrator password login.
    await client.query('INSERT INTO admin_accounts (user_id,enabled) VALUES ($1,true)', [parallelUsers[0].id]);
    identity = { email: "parallel@demo.example", sub: "parallel", emailVerified: true };
    const googleAdmin = new Browser(); const googleAdminStart = await start(googleAdmin);
    assert.notEqual((await callback(googleAdmin, googleAdminStart.data.url!)).headers.get("location"), "/account");
    console.log("Google OAuth integration passed: consent/state, verified signup, SMTP independence, repeat login, withdrawal preservation, errors and no account linking.");
  } finally { await client.close(); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
