import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createAuth, type AuthDatabase } from "../src/lib/auth/config";
import { createAccessGuards } from "../src/lib/auth/access-core";
import { ADMIN_IDLE_SECONDS, STORAGE_POLICY_VERSION } from "../src/lib/auth/policy";
import { gmailSmtpConfiguration } from "../src/lib/auth/email-config";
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
  async function publicDenied(browser: Browser, reason: "login" | "consent") {
    assert.deepEqual(await guards.requirePublicAccess(browser.headers()), { allowed: false, reason });
  }
  async function signUp(email: string, extra: object = {}) {
    const browser = new Browser();
    const result = await request(browser, "sign-up/email", {
      email, name: "Fictional test visitor", password, storageConsent: true,
      policyVersion: STORAGE_POLICY_VERSION, locale: "en", ...extra,
    });
    return { browser, ...result };
  }
  async function verify(email: string) {
    const message = messages.findLast((mail) => mail.to === email && mail.kind === "verification");
    assert.ok(message, "Verification email must be dispatched through the injected sender");
    const result = await request(new Browser(), message.url);
    assert.ok(result.response.status < 400, "Verification link must be accepted");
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
    assert.throws(() => gmailSmtpConfiguration({}));
    assert.throws(() => gmailSmtpConfiguration({ GMAIL_SMTP_USER: "mail@demo.example", GMAIL_SMTP_APP_PASSWORD: "normal-password" }));
    assert.deepEqual(gmailSmtpConfiguration({ GMAIL_SMTP_USER: " Mail@Demo.Example ", GMAIL_SMTP_APP_PASSWORD: "abcd efgh ijkl mnop" }),
      { user: "mail@demo.example", pass: "abcdefghijklmnop" });
    const noEmailAuth = createAuth({
      db, baseURL: origin, secret: randomBytes(48).toString("base64url"), production: false,
      ensureEmailConfigured: () => { throw new Error("Authentication email is not configured."); },
      sendMail: async () => { assert.fail("Unconfigured mail must be rejected before dispatch"); },
    });
    const noEmailResponse = await noEmailAuth.handler(new Request(`${origin}/api/auth/sign-up/email`, {
      method: "POST", headers: new Browser().headers({ "content-type": "application/json" }),
      body: JSON.stringify({ email: "unconfigured@demo.example", name: "Test", password, storageConsent: true, policyVersion: STORAGE_POLICY_VERSION }),
    }));
    assert.ok(noEmailResponse.status >= 400);
    assert.equal((await client.query('SELECT id FROM "user" WHERE email = $1', ["unconfigured@demo.example"])).rows.length, 0,
      "Missing email configuration must not create an unusable account");
    assert.ok((await signUp("missing-consent@demo.example", { storageConsent: false })).response.status >= 400);
    assert.ok((await signUp("wrong-policy@demo.example", { policyVersion: "obsolete-v0" })).response.status >= 400);
    const signup = await signUp("visitor@demo.example", {
      role: "admin", admin: true, emailVerified: true, twoFactorEnabled: true,
      adminMfaVerifiedAt: new Date().toISOString(), adminLastSeenAt: new Date().toISOString(),
    });
    assert.ok(signup.response.ok);
    const userRecord = (await client.query<{ id: string; email_verified: boolean; two_factor_enabled: boolean }>(
      'SELECT id, email_verified, two_factor_enabled FROM "user" WHERE email = $1', ["visitor@demo.example"],
    )).rows[0];
    assert.equal(userRecord.email_verified, false, "Client cannot verify its own email");
    assert.equal(userRecord.two_factor_enabled, false, "Client cannot claim MFA enrollment");
    assert.equal((await client.query("SELECT * FROM admin_accounts")).rows.length, 0, "Public registration must not create administrators");
    assert.equal((await client.query("SELECT * FROM visitors WHERE user_id = $1", [userRecord.id])).rows.length, 1);
    assert.equal((await client.query(`SELECT c.* FROM consents c JOIN visitors v ON v.id = c.visitor_id
      WHERE v.user_id = $1 AND c.policy_version = $2 AND c.withdrawn_at IS NULL`, [userRecord.id, STORAGE_POLICY_VERSION])).rows.length, 1);

    const unverified = await signIn(new Browser(), "visitor@demo.example");
    assert.ok(unverified.response.status >= 400, "Unverified accounts cannot sign in");
    const unknown = await signIn(new Browser(), "unknown@demo.example");
    const wrongPassword = await signIn(new Browser(), "visitor@demo.example", { password: "wrong-password-value" });
    assert.equal(unknown.data.code, wrongPassword.data.code, "Invalid credentials must not reveal account existence");
    await verify("visitor@demo.example");
    const visitorBrowser = new Browser();
    assert.ok((await signIn(visitorBrowser, "visitor@demo.example")).response.ok);
    assert.ok(await guards.getCurrentAccount(visitorBrowser.headers()));
    await denial(() => guards.getAdminAccess(visitorBrowser.headers()), "Ordinary accounts cannot access admin settings or pages");
    await publicAllowed(new Browser());
    await client.exec("UPDATE app_settings SET require_visitor_login = true");
    await publicDenied(new Browser(), "login");
    await publicAllowed(visitorBrowser);
    await client.query(`UPDATE consents SET withdrawn_at = now() WHERE visitor_id IN (SELECT id FROM visitors WHERE user_id = $1)`, [userRecord.id]);
    await publicDenied(visitorBrowser, "consent");
    await client.exec("UPDATE app_settings SET require_visitor_login = false");
    await publicAllowed(new Browser());
    await publicDenied(visitorBrowser, "consent");
    assert.ok((await request(visitorBrowser, "sign-out", {})).response.ok);
    assert.equal(await guards.getCurrentAccount(visitorBrowser.headers()), null, "Logout must revoke the session");

    const csrf = await request(new Browser(), "sign-in/email", { email: "visitor@demo.example", password }, { origin: "https://attacker.example" });
    assert.ok(csrf.response.status >= 400, "Foreign origins must not mutate auth state");

    const adminSignup = await signUp("administrator@demo.example");
    assert.ok(adminSignup.response.ok);
    await verify("administrator@demo.example");
    const adminId = (await client.query<{ id: string }>('SELECT id FROM "user" WHERE email = $1', ["administrator@demo.example"])).rows[0].id;
    // Owner action only: tests never expose this insertion through an application endpoint.
    await client.query("INSERT INTO admin_accounts (user_id, enabled) VALUES ($1, true)", [adminId]);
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

    // Verify reset links use the injected sender and invalidate old credentials.
    assert.ok((await request(new Browser(), "request-password-reset", { email: "visitor@demo.example", redirectTo: `${origin}/reset-password` })).response.ok);
    const reset = messages.findLast((message) => message.kind === "reset" && message.to === "visitor@demo.example");
    assert.ok(reset);
    const resetLink = await request(new Browser(), reset.url);
    const destination = resetLink.response.headers.get("location");
    assert.ok(destination);
    const token = new URL(destination, origin).searchParams.get("token");
    assert.ok(token);
    const newPassword = `Replacement!${randomBytes(18).toString("base64url")}`;
    assert.ok((await request(new Browser(), "reset-password", { token, newPassword })).response.ok);
    assert.ok((await signIn(new Browser(), "visitor@demo.example")).response.status >= 400);
    assert.ok((await signIn(new Browser(), "visitor@demo.example", { password: newPassword })).response.ok);

    const throttled = new Browser();
    for (let attempt = 0; attempt < 5; attempt++) {
      assert.ok((await signIn(throttled, "throttle@demo.example")).response.status >= 400);
    }
    assert.equal((await signIn(throttled, "throttle@demo.example")).response.status, 429,
      "Authentication attempts must be throttled persistently");
    assert.ok((await client.query("SELECT * FROM rate_limit")).rows.length > 0);

    console.log("Consent, verification/reset mail, credential privacy, session revocation, CSRF, MFA enrollment/challenge/recovery, disabled administrators, idle/absolute limits, and access-switch integration checks passed.");
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
