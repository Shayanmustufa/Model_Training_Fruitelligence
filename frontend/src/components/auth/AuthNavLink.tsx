"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import { useTranslations } from "next-intl";

export default function AuthNavLink() {
  const t = useTranslations("auth");
  const [destination, setDestination] = useState<"/login" | "/account" | "/admin">("/login");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/account", { cache: "no-store", signal: controller.signal }).then(async (response) => {
      if (!response.ok) return;
      const account = await response.json();
      if (!controller.signal.aborted) setDestination(account.isAdmin === true ? "/admin" : "/account");
    }).catch(() => {});
    return () => controller.abort();
  }, []);
  return <Link href={destination} prefetch={false} className="focus-ring-custom flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-primary hover:bg-primary/6"><UserRound aria-hidden="true" className="size-4" />{t(destination === "/admin" ? "adminHome.title" : destination === "/account" ? "accountLink" : "loginLink")}</Link>;
}
