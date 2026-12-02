"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Globe } from "lucide-react";

export default function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const locale = useLocale();
  const t = useTranslations("language");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  if (compact) return (
    <label title={t("label")} className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-foreground focus-within:ring-2 focus-within:ring-ring">
      <Globe className="h-4 w-4 text-primary" aria-hidden="true" />
      <span className="sr-only">{t("label")}</span>
      <select value={locale} disabled={pending} aria-label={t("label")} aria-busy={pending}
        className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-wait"
        onChange={(event) => {
          const next = event.target.value;
          if (!["en", "ur", "ar"].includes(next)) return;
          document.cookie = `locale=${next}; path=/; max-age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
          startTransition(() => router.refresh());
        }}>
        <option value="en" lang="en">{t("english")}</option>
        <option value="ur" lang="ur">{t("urdu")}</option>
        <option value="ar" lang="ar">{t("arabic")}</option>
      </select>
    </label>
  );
  return (
    <label className="flex h-10 items-center gap-1.5 rounded-lg border border-border bg-surface px-2 text-foreground">
      <Globe className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
      <span className="sr-only">{t("label")}</span>
      <select value={locale} disabled={pending} aria-label={t("label")} aria-busy={pending}
        className="max-w-24 min-w-0 cursor-pointer bg-surface text-sm text-foreground focus-ring-custom rounded disabled:opacity-60"
        onChange={(event) => {
          const next = event.target.value;
          if (!["en", "ur", "ar"].includes(next)) return;
          document.cookie = `locale=${next}; path=/; max-age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
          startTransition(() => router.refresh());
        }}>
        <option value="en" lang="en">{t("english")}</option>
        <option value="ur" lang="ur">{t("urdu")}</option>
        <option value="ar" lang="ar">{t("arabic")}</option>
      </select>
    </label>
  );
}
