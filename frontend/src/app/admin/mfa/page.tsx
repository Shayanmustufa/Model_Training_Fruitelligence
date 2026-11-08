import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import AuthShell from "@/components/auth/AuthShell";
import MfaPanel from "@/components/auth/MfaPanel";
import { getAdminAccess, getCurrentAccount } from "@/lib/auth/access";
import { AccessError } from "@/lib/auth/policy";
import { getDb } from "@/lib/db";
import { adminAccounts } from "@/lib/db/schema";
import { isAdminMfaRequired } from "@/lib/auth/mfa-policy";

export const dynamic = "force-dynamic";
export default async function AdminMfa() {
  if (!isAdminMfaRequired()) redirect("/admin");
  const requestHeaders = await headers();
  let enrollmentRequired = false;
  let alreadyAuthorized = false;
  let forbidden = false;
  let unavailable = false;
  try {
    const account = await getCurrentAccount(requestHeaders);
    if (account) {
      const [membership] = await getDb().select().from(adminAccounts).where(eq(adminAccounts.userId, account.user.id)).limit(1);
      if (!membership?.enabled || !account.user.emailVerified) forbidden = true;
      else {
        enrollmentRequired = !("twoFactorEnabled" in account.user && account.user.twoFactorEnabled === true);
        try { await getAdminAccess(requestHeaders); alreadyAuthorized = true; }
        catch (error) { if (!(error instanceof AccessError) || error.code !== "MFA_REQUIRED") throw error; }
      }
    }
  } catch (error) {
    if (error instanceof AccessError && error.code === "UNAUTHENTICATED") redirect("/admin/login");
    if (!(error instanceof AccessError && error.code === "MFA_REQUIRED")) unavailable = true;
  }
  if (forbidden || unavailable) {
    const t = await getTranslations("auth");
    return <AuthShell><p role="alert">{t(forbidden ? "errors.forbidden" : "errors.network")}</p></AuthShell>;
  }
  if (alreadyAuthorized) redirect("/admin");
  return <AuthShell><MfaPanel enrollmentRequired={enrollmentRequired} /></AuthShell>;
}
