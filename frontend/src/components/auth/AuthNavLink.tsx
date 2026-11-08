"use client";

import Link from "next/link";
import { UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { authClient } from "@/lib/auth/client";

export default function AuthNavLink() {
  const t = useTranslations("auth");
  const { data: session, isPending } = authClient.useSession();
  return <Link href={session ? "/account" : "/login"} prefetch={false} className="focus-ring-custom flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-primary hover:bg-primary/6" aria-busy={isPending}><UserRound aria-hidden="true" className="size-4" />{t(session ? "accountLink" : "loginLink")}</Link>;
}
