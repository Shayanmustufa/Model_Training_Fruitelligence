import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createAuth, type AuthDatabase } from "../src/lib/auth/config";
import { STORAGE_POLICY_VERSION } from "../src/lib/auth/policy";
import * as authSchema from "../src/lib/db/auth-schema";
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
  provider.validateAuthorizationCode = async () => {
    if (failExchange) throw new Error("Simulated code exchange failure");
    return { accessToken: "fictional-access-token", scopes: ["openid", "email", "profile"] };
  };
  provider.getUserInfo = async () => ({ user: { email: identity.email, name: "Test Google visitor", emailVerified: identity.emailVerified }, data: { sub: identity.sub } });
  async function callback(browser: Browser, url: string, extra = "") {
    const state = new URL(url).searchParams.get("state");
    assert.ok(state);
    return request(browser, `callback/google?state=${encodeURIComponent(state)}&code=test-code${extra}`);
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
    assert.equal((await request(browser, "get-session")).status, 200);
    assert.ok((await (await request(browser, "get-session")).json()).user);
    // Replaying a consumed state, or presenting it without its browser cookie, fails.
    assert.notEqual((await callback(browser, begun.data.url!)).headers.get("location"), "/account");
    const csrf = await start(new Browser());
    assert.notEqual((await callback(new Browser(), csrf.data.url!)).headers.get("location"), "/account");
    // A repeated signup/login must never silently restore withdrawn consent.
    await client.query("DELETE FROM visitors WHERE user_id=$1", [created.id]);
    const again = new Browser(); const againStart = await start(again);
    assert.equal((await callback(again, againStart.data.url!)).headers.get("location"), "/account");
    assert.equal((await client.query("SELECT * FROM visitors WHERE user_id=$1", [created.id])).rows.length, 0);
    // Login alone cannot create an account, even with spoofed additional state.
    identity = { ...identity, email: "no-consent@demo.example", sub: "no-consent" };
    const forged = new Browser(); const forgedStart = await start(forged, false, { additionalData: { ...consent, serverContext: { storageConsent: STORAGE_POLICY_VERSION } } });
    assert.notEqual((await callback(forged, forgedStart.data.url!)).headers.get("location"), "/account");
    assert.equal((await client.query('SELECT * FROM "user" WHERE email=$1', [identity.email])).rows.length, 0);
    identity = { email: "failed-storage@demo.example", sub: "failed-storage", emailVerified: true };
    await client.exec("CREATE FUNCTION reject_test_consent() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'simulated storage failure'; END $$ LANGUAGE plpgsql; CREATE TRIGGER reject_test_consent BEFORE INSERT ON consents FOR EACH ROW EXECUTE FUNCTION reject_test_consent();");
    const storage = new Browser(); const storageStart = await start(storage);
    assert.notEqual((await callback(storage, storageStart.data.url!)).headers.get("location"), "/account");
    assert.equal((await client.query('SELECT * FROM "user" WHERE email=$1', [identity.email])).rows.length, 0, "Failed consent provisioning cleans up the newly created auth identity");
    await client.exec("DROP TRIGGER reject_test_consent ON consents; DROP FUNCTION reject_test_consent();");
    const retried = new Browser(); const retriedStart = await start(retried);
    assert.equal((await callback(retried, retriedStart.data.url!)).headers.get("location"), "/account", "A failed signup can be retried");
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
    // A verified Google email does not auto-link an existing password/admin identity.
    const existingId = crypto.randomUUID();
    await client.query('INSERT INTO "user" (id,name,email,email_verified,created_at,updated_at) VALUES ($1,$2,$3,true,now(),now())', [existingId, "Existing visitor", "existing@demo.example"]);
    identity = { email: "existing@demo.example", sub: "different-subject", emailVerified: true };
    const collision = new Browser(); const collisionStart = await start(collision);
    assert.notEqual((await callback(collision, collisionStart.data.url!)).headers.get("location"), "/account");
    assert.equal((await client.query('SELECT * FROM account WHERE user_id=$1', [existingId])).rows.length, 0);
    console.log("Google OAuth integration passed: consent/state, verified signup, SMTP independence, repeat login, withdrawal preservation, errors and no account linking.");
  } finally { await client.close(); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
