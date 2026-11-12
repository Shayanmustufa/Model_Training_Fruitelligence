import { and, eq, gt, or, lte, sql } from "drizzle-orm";
import { isAPIError } from "better-auth/api";
import { session as sessions, user as users, account as providers } from "../db/auth-schema";
import { adminAccounts } from "../db/schema";
import type { Auth, AuthDatabase, CurrentAccount } from "./config";
import { AccessError, ADMIN_IDLE_SECONDS, ADMIN_SESSION_SECONDS, PUBLIC_AUTH_RESTORED_AT } from "./policy";

export type PublicAccess = { allowed: true } | { allowed: false; reason: "login" | "consent" | "unavailable" };

export function createAccessGuards({ db, getAuth, now = () => new Date() }: { db: AuthDatabase; getAuth: () => Auth; now?: () => Date; adminMfaRequired?: boolean }) {
  async function getCurrentAccount(headers: Headers): Promise<CurrentAccount | null> {
    try {
      const account = await getAuth().api.getSession({ headers, query: { disableCookieCache: true } });
      if (!account) return null;
      const timestamp = now();
      const [stored] = await db.select().from(sessions).where(and(eq(sessions.id, account.session.id), eq(sessions.userId, account.user.id))).limit(1);
      if (!stored) return null;
      const [membership] = await db.select().from(adminAccounts).where(eq(adminAccounts.userId, account.user.id)).limit(1);
      if (!account.user.emailVerified) return null;
      if (membership) {
        if (!membership.enabled) return null;
      } else {
        const linked = await db.select({ id: providers.providerId }).from(providers).where(eq(providers.userId, account.user.id));
        if (stored.createdAt < PUBLIC_AUTH_RESTORED_AT || !linked.some((p) => p.id === "google") || linked.some((p) => p.id !== "google")) return null;
      }
      const expired = (!!membership && stored.createdAt.getTime() <= timestamp.getTime() - ADMIN_SESSION_SECONDS * 1000) || stored.expiresAt <= timestamp;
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
      const timestamp = now();
      // One conditional UPDATE verifies role, session
      // age and prior idle deadline while touching only an authorized session.
      const [authorized] = await db.update(sessions).set({ adminLastSeenAt: timestamp }).where(and(
        eq(sessions.id, account.session.id), eq(sessions.userId, account.user.id),
        gt(sessions.expiresAt, timestamp),
        gt(sessions.createdAt, new Date(timestamp.getTime() - ADMIN_SESSION_SECONDS * 1000)),
        gt(sessions.adminLastSeenAt, new Date(timestamp.getTime() - ADMIN_IDLE_SECONDS * 1000)),
        sql`exists (select 1 from ${adminAccounts} a join ${users} u on u.id = a.user_id where a.user_id = ${sessions.userId} and a.enabled = true and u.email_verified = true)`,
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
    // Public browsing and inference do not depend on sessions, settings or DB availability.
    void headers;
    return { allowed: true };
  }

  return { getCurrentAccount, getAdminAccess, requirePublicAccess };
}
