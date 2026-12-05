"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

export default function ShowcaseLegacyRedirect() {
  const router = useRouter();
  const t = useTranslations("supplyViews");
  useEffect(() => {
    const view = location.hash === "#assistant" ? "assistant" : "dashboard";
    router.replace(`/operations-preview?view=${view}`);
  }, [router]);
  return <main className="mx-auto max-w-xl p-8 text-foreground"><p role="status">{t("opening")}</p></main>;
}
