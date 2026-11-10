import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createAuth, type AuthDatabase } from "../src/lib/auth/config";
import { createAccessGuards } from "../src/lib/auth/access-core";
import { ADMIN_IDLE_SECONDS } from "../src/lib/auth/policy";
import { parseAdminMfaRequired } from "../src/lib/auth/mfa-policy";
import * as authSchema from "../src/lib/db/auth-schema";
import * as appSchema from "../src/lib/db/schema";

const origin = "http://localhost:3000";
const password = `Test!${randomBytes(18).toString("base64url")}`;
let browserNumber = 0;
type AuthBody = {
  code?: string; message?: string; token?: string | null;
  user?: { id: string; email: string; emailVerified: boolean };
  twoFactorRedirect?: boolean; totpURI?: string; backupCodes?: string[];
};

class Browser {
  private cookies = new Map<string, string>();
  private address = `192.0.2.${++browserNumber}`;
  headers(extra: Record<string, string> = {}) {
    return new Headers({
      origin, "user-agent": "phase8-integration-test", "x-forwarded-for": this.address,
      cookie: [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; "), ...extra,
    });
  }
  capture(response: Response) {
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      const separator = pair.indexOf("=");
      const name = pair.slice(0, separator);
      const value = pair.slice(separator + 1);
      if (/max-age=0(?:;|$)/i.test(cookie) || !value) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
}

/** RFC 6238 generation from the authenticator URI, independent of Better Auth. */
function totp(uri: string) {
  const params = new URL(uri).searchParams;
  const encoded = params.get("secret")!;
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const character of encoded.replace(/=+$/, "").toUpperCase()) {
    const index = alphabet.indexOf(character);
    assert.ok(index >= 0);
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) bytes.push(parseInt(bits.slice(index, index + 8), 2));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / (Number(params.get("period") ?? 30) * 1000))));
  const digest = createHmac("sha1", Buffer.from(bytes)).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  const digits = Number(params.get("digits") ?? 6);
  return ((digest.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits).toString().padStart(digits, "0");
}

async function main() {
  const client = new PGlite();
  const database = drizzle(client, { schema: { ...authSchema, ...appSchema } });
  const db = database as unknown as AuthDatabase;
  const messages: { to: string; url: string; kind: string }[] = [];
  const secret = randomBytes(48).toString("base64url");
  const auth = createAuth({
    db, baseURL: origin, secret, production: false, adminMfaRequired: true,
    sendMail: async (message) => { messages.push(message); },
  });
  let now = new Date();
  const guards = createAccessGuards({ db, getAuth: () => auth, now: () => now, adminMfaRequired: true });
  async function request(browser: Browser, path: string, body?: object, extra: Record<string, string> = {}) {
    const headers = browser.headers(extra);
    if (body) headers.set("content-type", "application/json");
    const response = await auth.handler(new Request(new URL(path, `${origin}/api/auth/`), {
      method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined,
    }));
    browser.capture(response);
    const data = await response.clone().json().catch(() => ({})) as AuthBody;
    return { response, data };
  }
  async function denial(work: () => Promise<unknown>, explanation: string) {
    await assert.rejects(work, explanation);
  }
  async function publicAllowed(browser: Browser) {
    assert.deepEqual(await guards.requirePublicAccess(browser.headers()), { allowed: true });
  }
  async function signIn(browser: Browser, email: string, overrides: object = {}) {
    return request(browser, "sign-in/email", { email, password, ...overrides });
  }
  try {
    await migrate(database, { migrationsFolder: "./drizzle" });
    assert.equal(parseAdminMfaRequired(undefined), false);
    assert.equal(parseAdminMfaRequired("false"), false);
    assert.equal(parseAdminMfaRequired("true"), true);
    assert.throws(() => parseAdminMfaRequired("yes"));
    assert.throws(() => parseAdminMfaRequired(""));
    const publicEndpoints: [string, object | undefined][] = [
      ["sign-up/email", { email: "visitor@demo.example", name: "Visitor", password }],
      ["sign-in/social", { provider: "google", callbackURL: origin }],
      ["callback/google?code=fake&state=fake", undefined],
      ["request-password-reset", { email: "administrator@demo.example", redirectTo: origin }],
      ["reset-password", { token: "fake", newPassword: password }],
      ["send-verification-email", { email: "administrator@demo.example" }],
      ["verify-email?token=fake", undefined],
    ];
    for (const [endpoint, body] of publicEndpoints) {
      const result = await request(new Browser(), endpoint, body);
      assert.ok(result.response.status >= 400, `${endpoint} must be disabled`);
      assert.ok(result.response.status === 404 || result.data.code === "PUBLIC_AUTH_DISABLED", `${endpoint} must not reach a public authentication flow`);
    }
    assert.equal((await client.query('SELECT id FROM "user"')).rows.length, 0, "Blocked public authentication must not create identities");
    assert.equal(messages.length, 0, "Blocked public authentication must not dispatch email");

    const hashedPassword = await hashPassword(password);
    async function provision(email: string, membership: boolean | null, verified = true) {
      const id = randomUUID();
      await client.query('INSERT INTO "user" (id, name, email, email_verified) VALUES ($1, $2, $3, $4)', [id, "Fictional auth fixture", email, verified]);
      await client.query("INSERT INTO account (id, account_id, provider_id, user_id, password, updated_at) VALUES ($1, $2, 'credential', $2, $3, now())", [randomUUID(), id, hashedPassword]);
      if (membership !== null) await client.query("INSERT INTO admin_accounts (user_id, enabled) VALUES ($1, $2)", [id, membership]);
      return id;
    }
    const visitorId = await provision("visitor@demo.example", null);
    await provision("disabled@demo.example", false);
    await provision("unverified@demo.example", true, false);
    const adminId = await provision("administrator@demo.example", true);
    const unknown = await signIn(new Browser(), "unknown@demo.example");
    assert.ok(unknown.response.status >= 400);
    assert.equal(unknown.data.code, "INVALID_EMAIL_OR_PASSWORD");
    for (const email of ["visitor@demo.example", "disabled@demo.example", "unverified@demo.example"]) {
      const result = await signIn(new Browser(), email);
      assert.ok(result.response.status >= 400, `${email} must not sign in`);
      assert.equal(result.data.code, unknown.data.code, "Sign-in must not reveal membership or verification status");
    }
    const wrongPassword = await signIn(new Browser(), "administrator@demo.example", { password: "wrong-password-value" });
    assert.equal(wrongPassword.data.code, unknown.data.code);
    assert.equal((await client.query('SELECT id FROM session')).rows.length, 0, "Rejected sign-ins must not issue sessions");

    // Simulate an ordinary account cookie issued before public login was removed.
    const legacyBrowser = new Browser();
    const legacySession = { id: randomUUID(), token: randomBytes(24).toString("base64url") };
    await client.query('INSERT INTO session (id, token, user_id, expires_at, updated_at, admin_last_seen_at) VALUES ($1, $2, $3, $4, now(), now())', [legacySession.id, legacySession.token, visitorId, new Date(Date.now() + 3_600_000)]);
    const { makeSignature } = await import("better-auth/crypto");
    const signed = `${legacySession.token}.${await makeSignature(legacySession.token, secret)}`;
    legacyBrowser.capture(new Response(null, { headers: { "set-cookie": `better-auth.session_token=${encodeURIComponent(signed)}; Path=/; HttpOnly` } }));
    assert.equal(await guards.getCurrentAccount(legacyBrowser.headers()), null, "Existing public sessions must not authorize an account");
    await denial(() => guards.getAdminAccess(legacyBrowser.headers()), "Existing visitor cookies must not grant administration");
    await publicAllowed(new Browser());
    await client.exec("UPDATE app_settings SET require_visitor_login = true");
    await publicAllowed(new Browser());
    await publicAllowed(legacyBrowser);
    await client.exec("UPDATE app_settings SET require_visitor_login = false");
    const csrf = await request(new Browser(), "sign-in/email", { email: "administrator@demo.example", password }, { origin: "https://attacker.example" });
    assert.ok(csrf.response.status >= 400, "Foreign origins must not mutate auth state");

    const administrator = new Browser();
    assert.ok((await signIn(administrator, "administrator@demo.example", {
      adminMfaVerifiedAt: now.toISOString(), adminLastSeenAt: now.toISOString(),
    })).response.ok);
    await denial(() => guards.getAdminAccess(administrator.headers()), "Password and client-supplied MFA claims are insufficient");
    const enrollment = await request(administrator, "two-factor/enable", { password });
    assert.ok(enrollment.response.ok);
    assert.ok(enrollment.data.totpURI);
    assert.ok(enrollment.data.backupCodes?.length);
    await denial(() => guards.getAdminAccess(administrator.headers()), "Generating a secret does not prove its possession");
    const invalidTotp = await request(administrator, "two-factor/verify-totp", { code: "invalid" });
    assert.ok(invalidTotp.response.status >= 400);
    const code = totp(enrollment.data.totpURI);
    assert.ok((await request(administrator, "two-factor/verify-totp", { code })).response.ok);
    assert.ok(await guards.getAdminAccess(administrator.headers()), "A verified authenticator must unlock administration");

    // Temporarily disabled MFA must allow a fresh password session, even for
    // administrators who enrolled before the switch, without skipping idle/age limits.
    const noMfaAuth = createAuth({
      db, baseURL: origin, secret, production: false, adminMfaRequired: false,
      sendMail: async (message) => { messages.push(message); },
    });
    const noMfaGuards = createAccessGuards({ db, getAuth: () => noMfaAuth, now: () => now, adminMfaRequired: false });
    const passwordOnlyAdmin = new Browser();
    const passwordOnlyResponse = await noMfaAuth.handler(new Request(`${origin}/api/auth/sign-in/email`, {
      method: "POST", headers: passwordOnlyAdmin.headers({ "content-type": "application/json" }),
      body: JSON.stringify({ email: "administrator@demo.example", password }),
    }));
    passwordOnlyAdmin.capture(passwordOnlyResponse);
    const passwordOnlyData = await passwordOnlyResponse.json() as AuthBody;
    assert.ok(passwordOnlyResponse.ok);
    assert.notEqual(passwordOnlyData.twoFactorRedirect, true, "The disabled plugin must not challenge enrolled administrators");
    assert.ok(await noMfaGuards.getAdminAccess(passwordOnlyAdmin.headers()));
    await denial(() => guards.getAdminAccess(passwordOnlyAdmin.headers()), "Re-enabling MFA must deny an existing password-only session");
    await client.query(`UPDATE "session" SET admin_last_seen_at = $1 WHERE id = $2`, [new Date(now.getTime() - ADMIN_IDLE_SECONDS * 1000 - 1),
      (await noMfaGuards.getCurrentAccount(passwordOnlyAdmin.headers()))?.session.id]);
    await denial(() => noMfaGuards.getAdminAccess(passwordOnlyAdmin.headers()), "Password-only admin sessions still expire after thirty idle minutes");

    const absoluteAdmin = new Browser();
    const absoluteLogin = await noMfaAuth.handler(new Request(`${origin}/api/auth/sign-in/email`, {
      method: "POST", headers: absoluteAdmin.headers({ "content-type": "application/json" }),
      body: JSON.stringify({ email: "administrator@demo.example", password }),
    }));
    absoluteAdmin.capture(absoluteLogin);
    assert.ok(absoluteLogin.ok);
    const absoluteSession = await noMfaGuards.getCurrentAccount(absoluteAdmin.headers());
    assert.ok(absoluteSession);
    await client.query(`UPDATE "session" SET created_at = $1 WHERE id = $2`,
      [new Date(now.getTime() - 8 * 60 * 60 * 1000 - 1), absoluteSession.session.id]);
    await denial(() => noMfaGuards.getAdminAccess(absoluteAdmin.headers()), "Password-only admin sessions still expire after eight hours");

    await client.query("UPDATE admin_accounts SET enabled = false WHERE user_id = $1", [adminId]);
    await denial(() => guards.getAdminAccess(administrator.headers()), "Disabled membership must take effect without trusting session cache");
    await client.query("UPDATE admin_accounts SET enabled = true WHERE user_id = $1", [adminId]);
    assert.ok(await guards.getAdminAccess(administrator.headers()));
    now = new Date(now.getTime() + 30 * 60 * 1000 + 1);
    await denial(() => guards.getAdminAccess(administrator.headers()), "Thirty minutes idle must end administrator access");
    now = new Date();

    const mfaLogin = new Browser();
    const challenge = await signIn(mfaLogin, "administrator@demo.example");
    assert.equal(challenge.data.twoFactorRedirect, true, "New sign-in must challenge even an enrolled administrator");
    await denial(() => guards.getAdminAccess(mfaLogin.headers()), "An unfinished MFA challenge has no admin access");
    assert.ok((await request(mfaLogin, "two-factor/verify-backup-code", { code: enrollment.data.backupCodes[0], trustDevice: true })).response.status >= 400);
    assert.ok((await request(mfaLogin, "two-factor/verify-backup-code", { code: enrollment.data.backupCodes[0], disableSession: true })).response.status >= 400);
    assert.ok((await request(mfaLogin, "two-factor/verify-backup-code", { code: enrollment.data.backupCodes[0] })).response.ok);
    assert.ok(await guards.getAdminAccess(mfaLogin.headers()), "A valid recovery code proves the second factor");
    await request(mfaLogin, "sign-out", {});
    const replay = new Browser();
    await signIn(replay, "administrator@demo.example");
    assert.ok((await request(replay, "two-factor/verify-backup-code", { code: enrollment.data.backupCodes[0] })).response.status >= 400,
      "Recovery codes must be single-use");
    assert.ok((await request(replay, "two-factor/verify-totp", { code: totp(enrollment.data.totpURI) })).response.ok);
    assert.ok(await guards.getAdminAccess(replay.headers()));
    const eightHoursAgo = new Date(now.getTime() - 8 * 60 * 60 * 1000 - 1);
    await client.query(`UPDATE "session" SET created_at = $1, admin_last_seen_at = $2 WHERE user_id = $3`, [eightHoursAgo, now, adminId]);
    const expiredSession = await request(replay, "get-session");
    assert.equal(expiredSession.response.status, 401, "Raw auth session reads must enforce the absolute administrator deadline");
    assert.equal(expiredSession.data.code, "SESSION_EXPIRED");
    await denial(() => guards.getAdminAccess(replay.headers()), "An active session must still end after eight hours");

    const idleRaw = new Browser();
    await signIn(idleRaw, "administrator@demo.example");
    assert.ok((await request(idleRaw, "two-factor/verify-totp", { code: totp(enrollment.data.totpURI) })).response.ok);
    assert.ok(await guards.getAdminAccess(idleRaw.headers()));
    await client.query('UPDATE "session" SET admin_last_seen_at = $1 WHERE user_id = $2', [new Date(Date.now() - 31 * 60 * 1000), adminId]);
    assert.ok((await request(idleRaw, "two-factor/verify-totp", { code: totp(enrollment.data.totpURI) })).response.status >= 400,
      "Raw MFA endpoints must not revive an idle administrator session");
    await denial(() => guards.getAdminAccess(idleRaw.headers()), "Idle raw-auth attempts must remain denied");

    const logoutAdmin = new Browser();
    const logoutResponse = await noMfaAuth.handler(new Request(`${origin}/api/auth/sign-in/email`, {
      method: "POST", headers: logoutAdmin.headers({ "content-type": "application/json" }),
      body: JSON.stringify({ email: "administrator@demo.example", password }),
    }));
    logoutAdmin.capture(logoutResponse);
    assert.ok(logoutResponse.ok);
    assert.ok(await noMfaGuards.getAdminAccess(logoutAdmin.headers()));
    const signOut = await noMfaAuth.handler(new Request(`${origin}/api/auth/sign-out`, {
      method: "POST", headers: logoutAdmin.headers({ "content-type": "application/json" }), body: "{}",
    }));
    logoutAdmin.capture(signOut);
    assert.ok(signOut.ok);
    assert.equal(await noMfaGuards.getCurrentAccount(logoutAdmin.headers()), null, "Administrator logout must revoke the session");

    const throttled = new Browser();
    for (let attempt = 0; attempt < 5; attempt++) {
      assert.ok((await signIn(throttled, "throttle@demo.example")).response.status >= 400);
    }
    assert.equal((await signIn(throttled, "throttle@demo.example")).response.status, 429,
      "Authentication attempts must be throttled persistently");
    assert.ok((await client.query("SELECT * FROM rate_limit")).rows.length > 0);

    console.log("Administrator-only auth passed: public endpoints disabled, membership/verification checks, legacy visitor rejection, unrestricted public access, session revocation, CSRF, MFA enrollment/challenge/recovery, throttling, and idle/absolute limits.");
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
