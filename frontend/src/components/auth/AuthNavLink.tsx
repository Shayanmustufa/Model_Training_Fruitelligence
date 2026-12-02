"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import { useTranslations } from "next-intl";

export default function AuthNavLink({ compact = false }: { compact?: boolean }) {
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
  const label = t(destination === "/admin" ? "adminHome.title" : destination === "/account" ? "accountLink" : "loginLink");
  return <Link href={destination} prefetch={false} aria-label={compact ? label : undefined} title={compact ? label : undefined}
    className={`focus-ring-custom flex min-h-10 items-center justify-center gap-2 rounded-lg text-sm font-medium text-primary hover:bg-primary/10 ${compact ? "w-10 p-2" : "px-3 py-2"}`}>
    <UserRound aria-hidden="true" className="size-4 shrink-0" />{compact ? <span className="sr-only">{label}</span> : label}
  </Link>;
}
