import { verifyPassword } from "better-auth/crypto";
import { and, eq, gt, isNull, lte, sql } from "drizzle-orm";
import { account as credentials, rateLimit, session, user } from "../db/auth-schema";
import { adminAccounts, consents, visitors } from "../db/schema";
import type { AuthDatabase } from "./config";
import { getCurrentAccount } from "./access";
import { AccessError, STORAGE_POLICY_VERSION, authLocale } from "./policy";

export class AccountError extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}

async function ownedAccount(headers: Headers) {
  const current = await getCurrentAccount(headers);
  if (!current) throw new AccessError("UNAUTHENTICATED");
  return current;
}

async function checkPassword(db: AuthDatabase, userId: string, password: string) {
  if (typeof password !== "string" || password.length > 128) throw new AccountError("INVALID_PASSWORD", 403);
  const key = `account-confirm:${userId}`;
  const now = Date.now();
  const [limit] = await db.insert(rateLimit).values({ key, count: 1, lastRequest: now }).onConflictDoUpdate({
    target: rateLimit.key,
    set: { count: sql`case when ${rateLimit.lastRequest} <= ${now - 60_000} then 1 else ${rateLimit.count} + 1 end`, lastRequest: sql`case when ${rateLimit.lastRequest} <= ${now - 60_000} then ${now} else ${rateLimit.lastRequest} end` },
  }).returning({ count: rateLimit.count });
  if (limit.count > 5) throw new AccountError("RATE_LIMITED", 429);
  const [record] = await db.select({ password: credentials.password }).from(credentials).where(and(eq(credentials.userId, userId), eq(credentials.providerId, "credential"))).limit(1);
  if (!record?.password || !await verifyPassword({ hash: record.password, password })) throw new AccountError("INVALID_PASSWORD", 403);
}

async function confirmAccount(db: AuthDatabase, current: Awaited<ReturnType<typeof ownedAccount>>, password: string) {
  const providers = await db.select({ providerId: credentials.providerId }).from(credentials).where(eq(credentials.userId, current.user.id));
  // A credential account always requires its password, including linked accounts.
  if (providers.some((provider) => provider.providerId === "credential")) {
    await checkPassword(db, current.user.id, password);
    return;
  }
  if (!providers.some((provider) => provider.providerId === "google")) throw new AccountError("REAUTHENTICATION_REQUIRED", 403);
  const now = new Date();
  // Read the authoritative session and verification flag; a refreshed old session
  // must not extend the confirmation window for irreversible account actions.
  const [recent] = await db.select({ id: session.id }).from(session).innerJoin(user, eq(user.id, session.userId)).where(and(
    eq(session.id, current.session.id), eq(session.userId, current.user.id),
    eq(user.emailVerified, true), gt(session.expiresAt, now),
    gt(session.createdAt, new Date(now.getTime() - 5 * 60_000)), lte(session.createdAt, now),
  )).limit(1);
  if (!recent) throw new AccountError("REAUTHENTICATION_REQUIRED", 403);
}

export async function accountSummary(db: AuthDatabase, headers: Headers) {
  const current = await ownedAccount(headers);
  const [consent] = await db.select({ id: consents.id }).from(consents).innerJoin(visitors, eq(visitors.id, consents.visitorId)).where(and(eq(visitors.userId, current.user.id), eq(consents.purpose, "health_history"), eq(consents.policyVersion, STORAGE_POLICY_VERSION), isNull(consents.withdrawnAt))).limit(1);
  const [admin] = await db.select({ id: adminAccounts.userId }).from(adminAccounts).where(and(eq(adminAccounts.userId, current.user.id), eq(adminAccounts.enabled, true))).limit(1);
  const [credential] = await db.select({ id: credentials.id }).from(credentials).where(and(eq(credentials.userId, current.user.id), eq(credentials.providerId, "credential"))).limit(1);
  return { name: current.user.name, email: current.user.email, emailVerified: current.user.emailVerified, hasStorageConsent: !admin && !!consent, isAdmin: !!admin, hasPassword: !!credential };
}

export async function renewConsent(db: AuthDatabase, headers: Headers, locale: unknown) {
  const current = await ownedAccount(headers);
  if (!current.user.emailVerified) throw new AccountError("EMAIL_NOT_VERIFIED", 403);
  const [admin] = await db.select({ id: adminAccounts.userId }).from(adminAccounts).where(eq(adminAccounts.userId, current.user.id)).limit(1);
  if (admin) throw new AccountError("ADMIN_ACCOUNT_PROTECTED", 403);
  await db.transaction(async (tx) => {
    // The user row serializes concurrent renewals; the partial unique index is the final guard.
    await tx.execute(sql`select id from "user" where id = ${current.user.id} for update`);
    const [existing] = await tx.select({ id: visitors.id }).from(visitors).where(eq(visitors.userId, current.user.id)).limit(1);
    const visitor = existing ?? (await tx.insert(visitors).values({ userId: current.user.id, locale: authLocale(locale) }).returning({ id: visitors.id }))[0];
    const [active] = await tx.select({ id: consents.id, policyVersion: consents.policyVersion }).from(consents).where(and(eq(consents.visitorId, visitor.id), eq(consents.purpose, "health_history"), isNull(consents.withdrawnAt))).limit(1);
    if (active?.policyVersion === STORAGE_POLICY_VERSION) return;
    if (active) await tx.update(consents).set({ withdrawnAt: new Date() }).where(eq(consents.id, active.id));
    await tx.insert(consents).values({ visitorId: visitor.id, purpose: "health_history", policyVersion: STORAGE_POLICY_VERSION });
  });
}

export async function withdrawConsent(db: AuthDatabase, headers: Headers, password: string) {
  const current = await ownedAccount(headers);
  await confirmAccount(db, current, password);
  await db.delete(visitors).where(eq(visitors.userId, current.user.id));
}

export async function deleteAccount(db: AuthDatabase, headers: Headers, password: string) {
  const current = await ownedAccount(headers);
  const [admin] = await db.select({ id: adminAccounts.userId }).from(adminAccounts).where(eq(adminAccounts.userId, current.user.id)).limit(1);
  if (admin) throw new AccountError("ADMIN_ACCOUNT_PROTECTED", 403);
  await confirmAccount(db, current, password);
  await db.transaction(async (tx) => {
    // Serialize role assignment with deletion and recheck protection while the
    // owner is locked; the earlier check alone leaves a membership-change race.
    await tx.execute(sql`select id from "user" where id = ${current.user.id} for update`);
    const [protectedAccount] = await tx.select({ id: adminAccounts.userId }).from(adminAccounts).where(eq(adminAccounts.userId, current.user.id)).limit(1);
    if (protectedAccount) throw new AccountError("ADMIN_ACCOUNT_PROTECTED", 403);
    await tx.delete(rateLimit).where(eq(rateLimit.key, `account-confirm:${current.user.id}`));
    await tx.delete(user).where(eq(user.id, current.user.id));
  });
}
