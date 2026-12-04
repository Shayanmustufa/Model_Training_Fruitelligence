"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { authClient } from "@/lib/auth/client";
import { safeReturnPath, STORAGE_POLICY_VERSION } from "@/lib/auth/policy";
import { errorKey, FormStatus, inputClass, SubmitButton } from "./form-ui";

export default function BasicAuthForm({ register = false, initialError, returnTo = "/account" }: { register?: boolean; initialError?: string; returnTo?: string }) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError ? t(errorKey(initialError)) : "");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const username = String(fields.get("username") || "").trim().toLowerCase();
    const password = String(fields.get("password") || "");
    setBusy(true); setError("");
    try {
      if (register) {
        const response = await fetch("/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password, storageConsent: fields.get("consent") === "on", policyVersion: STORAGE_POLICY_VERSION, locale }) });
        if (!response.ok) { const result = await response.json().catch(() => ({})); setError(t(errorKey(result.code))); return; }
      }
      const result = await authClient.signIn.username({ username, password });
      if (result.error) { setError(t(errorKey(result.error.code))); return; }
      router.replace(safeReturnPath(returnTo, "/account")); router.refresh();
    } catch { setError(t("errors.network")); }
    finally { setBusy(false); }
  }

  return <section>
    <h1 className="font-display text-3xl leading-tight font-semibold text-primary sm:text-4xl">{t(register ? "register.title" : "login.title")}</h1>
    <p className="mt-4 text-base leading-relaxed text-foreground-muted">{t(register ? "basic.registerDescription" : "basic.loginDescription")}</p>
    <form onSubmit={submit} className="mt-8 space-y-5 rounded-xl border border-border bg-surface p-6 text-foreground sm:p-8" aria-busy={busy}>
      <FormStatus error={error} />
      <label className="block text-sm font-medium">{t("username")}<input name="username" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={30} pattern="[A-Za-z0-9_]{3,30}" disabled={busy} dir="ltr" aria-describedby="username-help" className={inputClass} /></label>
      <p id="username-help" className="text-sm text-foreground-muted">{t("basic.usernameHelp")}</p>
      <label className="block text-sm font-medium">{t("password")}<input name="password" type="password" autoComplete={register ? "new-password" : "current-password"} required minLength={register ? 12 : undefined} maxLength={128} disabled={busy} aria-describedby={register ? "password-help" : undefined} className={inputClass} /></label>
      {register && <><p id="password-help" className="text-sm text-foreground-muted">{t("passwordHelp")}</p><label className="flex items-start gap-3 rounded-lg bg-background-light p-4 text-sm leading-relaxed"><input name="consent" type="checkbox" required disabled={busy} className="mt-1 size-5 shrink-0 accent-primary" /><span>{t("basic.agreement")} <Link href="/privacy" className="underline underline-offset-4">{t("privacyLink")}</Link></span></label></>}
      <SubmitButton busy={busy}>{t(register ? "register.submit" : "login.submit")}</SubmitButton>
      {!register && <p className="text-sm leading-relaxed text-foreground-muted">{t("basic.existingConsent")}</p>}
      <div className="flex flex-wrap justify-between gap-4 text-sm"><Link href={register ? "/login" : "/register"} className="focus-ring-custom rounded text-primary underline underline-offset-4">{t(register ? "loginLink" : "registerLink")}</Link><Link href="/" className="focus-ring-custom rounded text-primary underline underline-offset-4">{t("basic.guest")}</Link></div>
    </form>
  </section>;
}
