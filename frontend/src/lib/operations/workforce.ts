import "server-only";
import { eq } from "drizzle-orm";
import { getSessionCookie } from "better-auth/cookies";
import { getCurrentAccount } from "@/lib/auth/access";
import { AccessError } from "@/lib/auth/policy";
import { getDb } from "@/lib/db";
import { adminAccounts } from "@/lib/db/schema";

export async function workforceIdentity(headers: Headers) {
  if (!getSessionCookie(headers)) throw new AccessError("UNAUTHENTICATED");
  const account = await getCurrentAccount(headers);
  if (!account) throw new AccessError("UNAUTHENTICATED");
  if (!account.user.username) throw new AccessError("ADMIN_FORBIDDEN");
  const [membership] = await getDb().select({ userId: adminAccounts.userId }).from(adminAccounts)
    .where(eq(adminAccounts.userId, account.user.id)).limit(1);
  if (membership) throw new AccessError("ADMIN_FORBIDDEN");
  return account.user.id;
}
