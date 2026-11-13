import Link from "next/link";
import { getTranslations } from "next-intl/server";
import AuthShell from "@/components/auth/AuthShell";
import AuthForm from "@/components/auth/AuthForm";
import { isAdminMfaRequired } from "@/lib/auth/mfa-policy";
export const dynamic = "force-dynamic";
export default async function AdminLogin() {
  const t = await getTranslations("auth.adminEntry");
  return (
    <AuthShell>
      <AuthForm mode="admin-login" adminMfaRequired={isAdminMfaRequired()} />
      <Link href="/login" className="focus-ring-custom mt-6 inline-flex min-h-11 items-center rounded-lg px-3 py-2 text-sm text-primary underline underline-offset-4">{t("backToUserSignIn")}</Link>
    </AuthShell>
  );
}
