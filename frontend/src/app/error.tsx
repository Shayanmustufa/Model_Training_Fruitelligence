"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { AlertCircle } from "lucide-react";

export default function ErrorPage({ reset, unstable_retry }: {
  error: Error & { digest?: string };
  reset: () => void;
  unstable_retry?: () => void;
}) {
  const t = useTranslations("pageFeedback");
  return (
    <main className="flex min-h-dvh flex-1 items-center justify-center bg-background-light px-4 py-16 text-foreground">
      <div role="alert" className="w-full max-w-lg rounded-3xl border border-border bg-surface p-6 text-center shadow-sm sm:p-10">
        <AlertCircle className="mx-auto mb-5 h-10 w-10 text-destructive" aria-hidden="true" />
        <h1 className="font-display text-2xl font-bold text-primary sm:text-3xl">{t("errorTitle")}</h1>
        <p className="mt-4 font-body text-base leading-relaxed text-foreground-muted">{t("errorMessage")}</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <button type="button" onClick={() => (unstable_retry ?? reset)()} className="btn-primary focus-ring-custom">
            {t("retry")}
          </button>
          <Link href="/" className="btn-secondary focus-ring-custom inline-flex items-center justify-center">
            {t("backHome")}
          </Link>
        </div>
      </div>
    </main>
  );
}
