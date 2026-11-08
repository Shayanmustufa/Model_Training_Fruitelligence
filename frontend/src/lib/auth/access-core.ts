import { and, eq, gt, isNotNull, isNull, or, lte, sql } from "drizzle-orm";
import { isAPIError } from "better-auth/api";
import { session as sessions, user as users, twoFactor } from "../db/auth-schema";
import { adminAccounts, appSettings, consents, visitors } from "../db/schema";
import type { Auth, AuthDatabase, CurrentAccount } from "./config";
import { AccessError, ADMIN_IDLE_SECONDS, ADMIN_SESSION_SECONDS, STORAGE_POLICY_VERSION } from "./policy";

export type PublicAccess = { allowed: true } | { allowed: false; reason: "login" | "consent" | "unavailable" };

export function createAccessGuards({ db, getAuth, now = () => new Date(), adminMfaRequired = false }: { db: AuthDatabase; getAuth: () => Auth; now?: () => Date; adminMfaRequired?: boolean }) {
  async function getCurrentAccount(headers: Headers): Promise<CurrentAccount | null> {
    try {
      const account = await getAuth().api.getSession({ headers, query: { disableCookieCache: true } });
      if (!account) return null;
      const timestamp = now();
      const [stored] = await db.select().from(sessions).where(and(eq(sessions.id, account.session.id), eq(sessions.userId, account.user.id))).limit(1);
      if (!stored) return null;
      const [membership] = await db.select().from(adminAccounts).where(eq(adminAccounts.userId, account.user.id)).limit(1);
      const expired = stored.createdAt.getTime() <= timestamp.getTime() - ADMIN_SESSION_SECONDS * 1000 || stored.expiresAt <= timestamp;
      const idle = membership && (!stored.adminLastSeenAt || stored.adminLastSeenAt.getTime() <= timestamp.getTime() - ADMIN_IDLE_SECONDS * 1000);
      if (expired || idle) {
        await db.delete(sessions).where(and(eq(sessions.id, stored.id), eq(sessions.userId, account.user.id)));
        return null;
      }
      return account;
    } catch (error) {
      if (error instanceof AccessError) throw error;
      if (isAPIError(error) && error.statusCode === 401) return null;
      throw new AccessError("AUTH_UNAVAILABLE");
    }
  }

  async function getAdminAccess(headers: Headers) {
    try {
      const account = await getCurrentAccount(headers);
      if (!account) throw new AccessError("UNAUTHENTICATED");
      const [admin] = await db.select().from(adminAccounts).where(and(eq(adminAccounts.userId, account.user.id), eq(adminAccounts.enabled, true))).limit(1);
      if (!admin || !account.user.emailVerified) throw new AccessError("ADMIN_FORBIDDEN");
      const [stored] = await db.select().from(sessions).where(and(eq(sessions.id, account.session.id), eq(sessions.userId, account.user.id))).limit(1);
      if (!stored) throw new AccessError("UNAUTHENTICATED");
      if (!stored.adminLastSeenAt) throw new AccessError("UNAUTHENTICATED");
      if (adminMfaRequired && (!stored.adminMfaVerifiedAt || !("twoFactorEnabled" in account.user && account.user.twoFactorEnabled === true))) throw new AccessError("MFA_REQUIRED");
      const timestamp = now();
      // One conditional UPDATE verifies role, current MFA configuration, session
      // age and prior idle deadline while touching only an authorized session.
      const [authorized] = await db.update(sessions).set({ adminLastSeenAt: timestamp }).where(and(
        eq(sessions.id, account.session.id), eq(sessions.userId, account.user.id),
        gt(sessions.expiresAt, timestamp),
        gt(sessions.createdAt, new Date(timestamp.getTime() - ADMIN_SESSION_SECONDS * 1000)),
        adminMfaRequired ? isNotNull(sessions.adminMfaVerifiedAt) : undefined,
        gt(sessions.adminLastSeenAt, new Date(timestamp.getTime() - ADMIN_IDLE_SECONDS * 1000)),
        adminMfaRequired
          ? sql`exists (select 1 from ${adminAccounts} a join ${users} u on u.id = a.user_id join ${twoFactor} f on f.user_id = u.id where a.user_id = ${sessions.userId} and a.enabled = true and u.email_verified = true and u.two_factor_enabled = true and f.verified = true)`
          : sql`exists (select 1 from ${adminAccounts} a join ${users} u on u.id = a.user_id where a.user_id = ${sessions.userId} and a.enabled = true and u.email_verified = true)`,
      )).returning({ id: sessions.id });
      if (!authorized) {
        await db.delete(sessions).where(and(eq(sessions.id, account.session.id), or(
          lte(sessions.expiresAt, timestamp),
          lte(sessions.createdAt, new Date(timestamp.getTime() - ADMIN_SESSION_SECONDS * 1000)),
          lte(sessions.adminLastSeenAt, new Date(timestamp.getTime() - ADMIN_IDLE_SECONDS * 1000)),
        )));
        throw new AccessError("ADMIN_FORBIDDEN");
      }
      return { session: account, admin };
    } catch (error) {
      if (error instanceof AccessError) throw error;
      throw new AccessError("AUTH_UNAVAILABLE");
    }
  }

  async function requirePublicAccess(headers: Headers): Promise<PublicAccess> {
    try {
      const [settings] = await db.select({ required: appSettings.requireVisitorLogin }).from(appSettings).where(eq(appSettings.singleton, true)).limit(1);
      if (!settings) return { allowed: false, reason: "unavailable" };
      const account = await getCurrentAccount(headers);
      if (!account) return settings.required ? { allowed: false, reason: "login" } : { allowed: true };
      if (!account.user.emailVerified) return { allowed: false, reason: "login" };
      const [consent] = await db.select({ id: consents.id }).from(consents).innerJoin(visitors, eq(visitors.id, consents.visitorId)).where(and(
        eq(visitors.userId, account.user.id), eq(consents.purpose, "health_history"),
        eq(consents.policyVersion, STORAGE_POLICY_VERSION), isNull(consents.withdrawnAt),
      )).limit(1);
      return consent ? { allowed: true } : { allowed: false, reason: "consent" };
    } catch {
      return { allowed: false, reason: "unavailable" };
    }
  }

  return { getCurrentAccount, getAdminAccess, requirePublicAccess };
}
