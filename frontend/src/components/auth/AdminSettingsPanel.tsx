"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

export default function AdminSettingsPanel() {
  const t = useTranslations("auth");
  return <section><Link href="/admin" className="focus-ring-custom inline-block py-2 text-sm text-primary underline underline-offset-4">{t("adminHome.title")}</Link><h1 className="mt-3 text-2xl font-semibold text-primary">{t("settings.title")}</h1><div className="mt-6 rounded-xl bg-white p-6 sm:p-8"><p className="leading-relaxed text-foreground-muted">{t("settings.publicAccess")}</p></div></section>;
}
