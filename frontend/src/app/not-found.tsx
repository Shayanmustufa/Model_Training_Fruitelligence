import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Leaf } from "lucide-react";

export default async function NotFound() {
  const t = await getTranslations("pageFeedback");
  return (
    <main className="flex min-h-dvh flex-1 items-center justify-center bg-background-light px-4 py-16 text-foreground">
      <div className="w-full max-w-lg rounded-3xl border border-border bg-surface p-6 text-center shadow-sm sm:p-10">
        <Leaf className="mx-auto mb-5 h-10 w-10 text-primary" aria-hidden="true" />
        <p className="mb-2 font-body text-sm font-bold text-accent-deep">404</p>
        <h1 className="font-display text-2xl font-bold text-primary sm:text-3xl">{t("notFoundTitle")}</h1>
        <p className="mt-4 font-body text-base leading-relaxed text-foreground-muted">{t("notFoundMessage")}</p>
        <Link href="/" className="btn-primary focus-ring-custom mt-8 inline-flex items-center justify-center">
          {t("backHome")}
        </Link>
      </div>
    </main>
  );
}
