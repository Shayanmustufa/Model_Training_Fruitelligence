import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, eq, ne } from "drizzle-orm";
import { getDb } from "../db";
import { session as sessions } from "../db/auth-schema";
import { adminAccounts, adminAuditLogs } from "../db/schema";
import { getAdminAccess } from "./access";
import { normalizePattern, verifyAdminPattern } from "./admin-pattern";
import { AccountError } from "./account-service";

export async function readSettings(headers: Headers) {
  const access = await getAdminAccess(headers);
  const [admin] = await getDb().select({ patternHash: adminAccounts.patternHash }).from(adminAccounts).where(eq(adminAccounts.userId, access.session.user.id)).limit(1);
  return { requireVisitorLogin: false, publicAuthenticationEnabled: true, patternConfigured: !!admin?.patternHash };
}

export async function changeAdminPattern(headers: Headers, currentValue: unknown, nextValue: unknown) {
  const currentPattern = normalizePattern(currentValue);
  const nextPattern = normalizePattern(nextValue);
  if (!currentPattern || !nextPattern || currentPattern === nextPattern) throw new AccountError("INVALID_PATTERN");
  const access = await getAdminAccess(headers);
  const db = getDb();
  const [admin] = await db.select({ patternHash: adminAccounts.patternHash }).from(adminAccounts).where(and(eq(adminAccounts.userId, access.session.user.id), eq(adminAccounts.enabled, true))).limit(1);
  if (!admin || !await verifyAdminPattern(admin.patternHash, currentPattern, verifyPassword)) throw new AccountError("INVALID_ADMIN_PATTERN", 401);
  await db.transaction(async (tx) => {
    await tx.update(adminAccounts).set({ patternHash: await hashPassword(nextPattern) }).where(eq(adminAccounts.userId, access.session.user.id));
    await tx.delete(sessions).where(and(eq(sessions.userId, access.session.user.id), ne(sessions.id, access.session.session.id)));
    await tx.insert(adminAuditLogs).values({ actorUserId: access.session.user.id, action: "admin_pattern_changed", targetType: "admin_account", targetId: access.session.user.id, outcome: "success" });
  });
  return { changed: true };
}
