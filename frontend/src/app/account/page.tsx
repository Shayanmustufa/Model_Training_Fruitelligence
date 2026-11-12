import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import AuthShell from "@/components/auth/AuthShell";
import AccountPanel from "@/components/auth/AccountPanel";
import { accountSummary } from "@/lib/auth/account-service";
import { getCurrentAccount } from "@/lib/auth/access";
import { getDb } from "@/lib/db";
import { AccessError } from "@/lib/auth/policy";

export const dynamic = "force-dynamic";
export default async function Account() {
  let summary;
  let unauthenticated = false;
  try {
    const requestHeaders = await headers();
    if (!await getCurrentAccount(requestHeaders)) unauthenticated = true;
    else summary = await accountSummary(getDb(), requestHeaders);
  } catch (error) {
    if (error instanceof AccessError && error.code === "UNAUTHENTICATED") unauthenticated = true;
    else {
      const t = await getTranslations("auth");
      return <AuthShell><p role="alert">{t("errors.network")}</p></AuthShell>;
    }
  }
  if (unauthenticated || !summary) redirect("/login?next=/account");
  if (summary.isAdmin) redirect("/admin");
  return <AuthShell wide><AccountPanel {...summary} /></AuthShell>;
}
