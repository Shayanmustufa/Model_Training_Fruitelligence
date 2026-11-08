import { and, eq } from "drizzle-orm";
import { getAdminAccess } from "./access";
import { adminAccounts, adminAuditLogs, appSettings } from "../db/schema";
import { getDb } from "../db";
import { AccessError } from "./policy";

export async function readSettings(headers: Headers) {
  await getAdminAccess(headers);
  const [settings] = await getDb().select().from(appSettings).where(eq(appSettings.singleton, true)).limit(1);
  if (!settings) throw new AccessError("AUTH_UNAVAILABLE");
  return { requireVisitorLogin: settings.requireVisitorLogin };
}

export async function updateSettings(headers: Headers, requireVisitorLogin: boolean) {
  const { session } = await getAdminAccess(headers);
  const db = getDb();
  return db.transaction(async (tx) => {
    // Row lock orders updates and ensures the audit entry is committed with the setting.
    await tx.select().from(appSettings).where(eq(appSettings.singleton, true)).for("update");
    const [membership] = await tx.select({ userId: adminAccounts.userId }).from(adminAccounts).where(and(eq(adminAccounts.userId, session.user.id), eq(adminAccounts.enabled, true))).limit(1);
    if (!membership) throw new AccessError("ADMIN_FORBIDDEN");
    const [settings] = await tx.update(appSettings).set({ requireVisitorLogin, updatedAt: new Date(), updatedBy: session.user.id }).where(eq(appSettings.singleton, true)).returning();
    if (!settings) throw new AccessError("AUTH_UNAVAILABLE");
    await tx.insert(adminAuditLogs).values({ actorUserId: session.user.id, action: "visitor_login_requirement_changed", targetType: "app_settings", targetId: "singleton", outcome: "success" });
    return { requireVisitorLogin: settings.requireVisitorLogin };
  });
}
