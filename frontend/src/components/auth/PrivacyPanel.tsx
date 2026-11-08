"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

export default function PrivacyPanel() {
  const t = useTranslations("auth");
  return <article><h1 className="text-2xl font-semibold text-primary">{t("policy.title")}</h1><p className="mt-4 text-sm text-foreground-muted">{t("policy.version")}</p><div className="mt-6 space-y-6 rounded-xl bg-white p-6 sm:p-8">{["account", "health", "retention", "control", "newsletter", "images"].map((section) => <section key={section}><h2 className="text-lg font-semibold">{t(`policy.${section}Title`)}</h2><p className="mt-3 leading-relaxed text-foreground-muted">{t(`policy.${section}Description`)}</p></section>)}<Link href="/account" className="focus-ring-custom inline-block rounded py-2 text-sm font-medium text-primary underline underline-offset-4">{t("accountLink")}</Link></div></article>;
}
