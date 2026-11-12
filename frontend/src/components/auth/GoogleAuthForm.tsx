"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { authClient } from "@/lib/auth/client";
import { safeReturnPath, STORAGE_POLICY_VERSION } from "@/lib/auth/policy";
import { buttonClass, errorKey, FormStatus } from "./form-ui";

export default function GoogleAuthForm({ configured, initialError, returnTo = "/account" }: { configured: boolean; initialError?: string; returnTo?: string }) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError ? t(errorKey(initialError)) : "");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!agreed || !configured || busy) return;
    setBusy(true); setError("");
    try {
      const result = await authClient.signIn.social({
        provider: "google", requestSignUp: true,
        callbackURL: safeReturnPath(returnTo, "/account"), newUserCallbackURL: "/account", errorCallbackURL: "/login",
        additionalData: { storageConsent: true, policyVersion: STORAGE_POLICY_VERSION, locale },
      });
      if (result.error) setError(t(errorKey(result.error.code)));
    } catch { setError(t("errors.network")); }
    finally { setBusy(false); }
  }

  return <section>
    <h1 className="font-display text-3xl leading-tight font-semibold text-primary sm:text-4xl">{t("login.title")}</h1>
    <p className="mt-4 text-base leading-relaxed text-foreground-muted">{t("googleEntry.description")}</p>
    <form onSubmit={submit} className="mt-8 space-y-5 rounded-xl bg-white p-6 sm:p-8" aria-busy={busy}>
      <FormStatus error={error || (!configured ? t("errors.googleUnavailable") : "")} />
      <label className="flex items-start gap-3 rounded-lg bg-background-light p-4 text-sm leading-relaxed">
        <input type="checkbox" required checked={agreed} onChange={(event) => setAgreed(event.target.checked)} disabled={busy || !configured} className="mt-1 size-5 shrink-0 accent-primary" />
        <span>{t("googleEntry.agreement")} <Link href="/privacy" className="underline underline-offset-4">{t("privacyLink")}</Link></span>
      </label>
      <button type="submit" disabled={!agreed || busy || !configured} className={`${buttonClass} w-full`}>{t(busy ? "working" : "googleContinue")}</button>
      <p className="text-sm leading-relaxed text-foreground-muted">{t("googleEntry.existingConsent")}</p>
      <Link href="/" className="focus-ring-custom inline-block rounded text-sm text-primary underline underline-offset-4">{t("googleEntry.guest")}</Link>
    </form>
  </section>;
}
