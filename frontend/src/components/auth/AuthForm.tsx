"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { authClient } from "@/lib/auth/client";
import { errorKey, FormStatus, inputClass, secondaryClass, SubmitButton } from "./form-ui";

export type AuthFormMode = "login" | "register" | "admin-login" | "forgot" | "reset" | "verify";
export default function AuthForm({ mode, token, returnTo = "/account", initialError, adminMfaRequired = false }: { mode: AuthFormMode; token?: string; returnTo?: "/" | "/account"; initialError?: string; adminMfaRequired?: boolean }) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError ? t(errorKey(initialError)) : "");
  const [success, setSuccess] = useState("");
  const [consent, setConsent] = useState(false);
  const [finished, setFinished] = useState(false);
  const isLogin = mode === "login" || mode === "admin-login";
  const title = mode === "admin-login" ? "adminLogin" : mode;

  async function googleSignIn() {
    setError(""); setSuccess("");
    if (mode === "register" && !consent) { setError(t("errors.consent")); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/sign-in/social", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "google", callbackURL: returnTo, newUserCallbackURL: "/account", errorCallbackURL: mode === "register" ? "/register" : "/login", disableRedirect: true,
          requestSignUp: mode === "register", additionalData: mode === "register" ? { storageConsent: true, policyVersion: "health-history-v1", locale } : undefined }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) { setError(t(errorKey(result?.code))); return; }
      if (!result || typeof result.url !== "string") { setError(t("errors.generic")); return; }
      const target = new URL(result.url);
      if (target.protocol !== "https:" || target.hostname !== "accounts.google.com") { setError(t("errors.generic")); return; }
      window.location.assign(target.toString());
    } catch { setError(t("errors.network")); }
    finally { setBusy(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "");
    setError(""); setSuccess(""); setBusy(true);
    try {
      if (mode === "register") {
        if (!consent) { setError(t("errors.consent")); return; }
        const response = await fetch("/api/auth/sign-up/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: String(form.get("name") || "").trim(), email, password, storageConsent: true, policyVersion: "health-history-v1", locale }) });
        const result = await response.json().catch(() => null);
        if (!response.ok) { setError(t(errorKey(result?.code))); return; }
        if (!result || typeof result.user?.id !== "string") { setError(t("errors.generic")); return; }
        router.push("/verify-email"); router.refresh(); return;
      }
      if (isLogin) {
        const result = await authClient.signIn.email({ email, password, rememberMe: false });
        if (result.error) { setError(t(errorKey(result.error.code))); return; }
        if (result.data && "twoFactorRedirect" in result.data && result.data.twoFactorRedirect) {
          router.push(mode === "admin-login" ? "/admin/mfa" : "/mfa"); router.refresh(); return;
        }
        router.push(mode === "admin-login" ? "/admin" : returnTo); router.refresh(); return;
      }
      if (mode === "forgot") {
        const result = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
        if (result.error) { setError(t(errorKey(result.error.code))); return; }
        setSuccess(t("resetSent"));
      } else if (mode === "reset") {
        if (!token) { setError(t("errors.token")); return; }
        const result = await authClient.resetPassword({ newPassword: password, token });
        if (result.error) { setError(t(errorKey(result.error.code))); return; }
        setSuccess(t("resetComplete")); setFinished(true);
      } else {
        const result = await authClient.sendVerificationEmail({ email, callbackURL: "/account" });
        if (result.error) { setError(t(errorKey(result.error.code))); return; }
        setSuccess(t("verificationSent"));
      }
    } catch { setError(t("errors.network")); }
    finally { setBusy(false); }
  }

  return (
    <section>
      <h1 className="font-display text-3xl leading-tight font-semibold text-primary sm:text-4xl">{t(`${title}.title`)}</h1>
      <p className="mt-4 text-base leading-relaxed text-foreground-muted">{t(mode === "admin-login" && adminMfaRequired ? "adminLogin.descriptionMfa" : `${title}.description`)}</p>
      <div className="mt-8 rounded-xl bg-white p-6 sm:p-8">
        <div className="mb-5"><FormStatus error={error} success={success} /></div>
        {(mode === "login" || mode === "register") && <div className="mb-6 space-y-4">
          {mode === "register" && <label className="flex items-start gap-3 rounded-lg bg-background-light p-4 text-sm leading-relaxed"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} disabled={busy} className="mt-1 size-5 shrink-0 accent-primary" /><span>{t("storageAgreement")} <Link href="/privacy" className="underline underline-offset-4">{t("privacyLink")}</Link></span></label>}
          <button type="button" onClick={googleSignIn} disabled={busy} className={`${secondaryClass} w-full`}>{t("googleContinue")}</button>
          <p className="text-center text-sm text-foreground-muted">{t("emailAlternative")}</p>
        </div>}
        <form onSubmit={submit} className="space-y-5" aria-busy={busy}>
          {!finished && <>
            {mode === "register" && <label className="block text-sm font-medium">{t("name")}<input name="name" autoComplete="name" maxLength={100} required className={inputClass} disabled={busy} /></label>}
            {mode !== "reset" && <label className="block text-sm font-medium">{t("email")}<input name="email" type="email" autoComplete="email" dir="ltr" maxLength={254} required className={inputClass} disabled={busy} /></label>}
            {(isLogin || mode === "register" || mode === "reset") && <label className="block text-sm font-medium">{t(mode === "reset" ? "newPassword" : "password")}<input name="password" type="password" autoComplete={isLogin ? "current-password" : "new-password"} minLength={isLogin ? undefined : 12} maxLength={128} required aria-describedby={isLogin ? undefined : "password-help"} className={inputClass} disabled={busy} />{!isLogin && <span id="password-help" className="mt-2 block text-sm font-normal text-foreground-muted">{t("passwordHelp")}</span>}</label>}

            <SubmitButton busy={busy}>{t(`${title}.submit`)}</SubmitButton>
          </>}
        </form>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-sm text-primary">
          {isLogin && <Link href="/forgot-password" className="focus-ring-custom rounded underline underline-offset-4">{t("forgotLink")}</Link>}
          {mode === "login" && <Link href="/register" className="focus-ring-custom rounded underline underline-offset-4">{t("registerLink")}</Link>}
          {!isLogin && <Link href="/login" className="focus-ring-custom rounded underline underline-offset-4">{t("loginLink")}</Link>}
          {mode === "admin-login" && <Link href="/login" className="focus-ring-custom rounded underline underline-offset-4">{t("visitorLogin")}</Link>}
          {mode === "login" && <Link href="/verify-email" className="focus-ring-custom rounded underline underline-offset-4">{t("resendLink")}</Link>}
        </div>
      </div>
    </section>
  );
}
