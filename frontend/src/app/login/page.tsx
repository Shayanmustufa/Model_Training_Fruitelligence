import Link from "next/link";
import { getTranslations } from "next-intl/server";
import AuthShell from "@/components/auth/AuthShell";
import BasicAuthForm from "@/components/auth/BasicAuthForm";
import { safeReturnPath } from "@/lib/auth/policy";

export const dynamic = "force-dynamic";
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; returnTo?: string; error?: string }> }) {
  const { next, returnTo, error } = await searchParams;
  const t = await getTranslations("auth.adminEntry");
  return (
    <AuthShell>
      <BasicAuthForm initialError={error} returnTo={safeReturnPath(returnTo ?? next, "/account")} />
      <section aria-labelledby="administrator-access" className="mt-8 border-t border-primary/15 pt-6">
        <h2 id="administrator-access" className="text-lg font-semibold text-primary">{t("title")}</h2>
        <p className="mt-2 text-sm leading-relaxed text-foreground-muted">{t("description")}</p>
        <Link href="/admin/login" className="focus-ring-custom mt-4 inline-flex min-h-11 items-center justify-center rounded-lg border border-primary/30 px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/5">{t("signIn")}</Link>
      </section>
    </AuthShell>
  );
}
