"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Settings2 } from "lucide-react";
import { buttonClass, secondaryClass } from "./form-ui";

export default function AdminHomePanel() {
  const t = useTranslations("auth");
  return <section><h1 className="text-2xl font-semibold text-primary">{t("adminHome.title")}</h1><p className="mt-3 leading-relaxed text-foreground-muted">{t("adminHome.description")}</p><section className="mt-6 rounded-xl bg-white p-6"><h2 className="text-lg font-semibold">{t("settings.title")}</h2><p className="mt-3 leading-relaxed text-foreground-muted">{t("adminHome.settingsDescription")}</p><div className="mt-5 flex flex-wrap gap-3"><Link href="/admin/settings" className={buttonClass}><Settings2 className="size-4" aria-hidden="true" />{t("adminHome.openSettings")}</Link><Link href="/account" className={secondaryClass}>{t("accountLink")}</Link></div></section><p className="mt-6 text-sm leading-relaxed text-foreground-muted">{t("adminHome.comingLater")}</p></section>;
}
