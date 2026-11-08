import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import AuthShell from "@/components/auth/AuthShell";
import AccountPanel from "@/components/auth/AccountPanel";
import { accountSummary } from "@/lib/auth/account-service";
import { getDb } from "@/lib/db";
import { AccessError } from "@/lib/auth/policy";

export const dynamic = "force-dynamic";
export default async function Account() {
  let summary;
  try { summary = await accountSummary(getDb(), await headers()); }
  catch (error) {
    if (error instanceof AccessError && error.code === "UNAUTHENTICATED") redirect("/login?next=/account");
    const t = await getTranslations("auth");
    return <AuthShell><p role="alert">{t("errors.network")}</p></AuthShell>;
  }
  return <AuthShell><AccountPanel {...summary} /></AuthShell>;
}
