"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { STORAGE_POLICY_VERSION } from "@/lib/auth/policy";
import { useLocale } from "next-intl";
import { authClient } from "@/lib/auth/client";
import { buttonClass, errorKey, FormStatus, inputClass, secondaryClass, SubmitButton } from "./form-ui";
import AccountProgress from "./AccountProgress";

export interface AccountPanelProps { name: string; username: string | null; hasStorageConsent: boolean; isAdmin: boolean; hasPassword: boolean }

export default function AccountPanel({ name, username, hasStorageConsent, isAdmin, hasPassword }: AccountPanelProps) {
  const t = useTranslations("auth");
  const router = useRouter();
  const locale = useLocale();
  const [action, setAction] = useState<"withdraw" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [consent, setConsent] = useState(hasStorageConsent);
  const [passwordChanged, setPasswordChanged] = useState(false);

  async function request(path: string, method: string, body?: object) {
    setError(""); setSuccess(""); setBusy(true);
    try {
      const response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      if (!response.ok) { const result = await response.json().catch(() => ({})); setError(t(result.code === "REAUTHENTICATION_REQUIRED" ? "errors.reauthentication" : errorKey(result.code))); return false; }
      return true;
    } catch { setError(t("errors.network")); return false; }
    finally { setBusy(false); }
  }

  async function destructive(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password") || "");
    const deleting = action === "delete";
    if (await request(deleting ? "/api/account" : "/api/account/consent", "DELETE", { password })) {
      setAction(null);
      if (deleting) { router.replace("/login"); router.refresh(); }
      else { setConsent(false); setSuccess(t("account.withdrawn")); router.refresh(); }
    }
  }

  async function signOut() {
    setBusy(true); setError("");
    try { const result = await authClient.signOut(); if (result.error) { setError(t("errors.generic")); return; } router.replace("/login"); router.refresh(); }
    catch { setError(t("errors.network")); }
    finally { setBusy(false); }
  }

  return <section>
    <div className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-2xl font-semibold text-primary">{t("account.title")}</h1><p className="mt-2 text-foreground-muted">{t("account.description")}</p></div><button onClick={signOut} disabled={busy} className={secondaryClass}>{t("signOut")}</button></div>
    <div className="mt-6 space-y-5"><FormStatus error={error} success={success} />
      <section className="rounded-xl bg-white p-6"><h2 className="text-lg font-semibold">{t("account.identity")}</h2><p dir="ltr" className="mt-3 break-words font-medium">{username || name}</p><p className="mt-2 text-sm text-foreground-muted">{t("basic.immutableUsername")}</p></section>
      {consent ? <AccountProgress /> : <p className="rounded-xl bg-white p-6 text-foreground-muted">{t("progress.inactive")}</p>}
      <section id="storage" className="rounded-xl bg-white p-6"><h2 className="text-lg font-semibold">{t("account.storageTitle")}</h2><p className="mt-3 leading-relaxed text-foreground-muted">{t("account.storageDescription")}</p><p className="mt-4 font-medium text-primary">{t(consent ? "account.consentActive" : "account.consentInactive")}</p>
        {consent ? <button disabled={busy} onClick={() => { setAction("withdraw"); setError(""); }} className={`${secondaryClass} mt-5`}>{t("account.withdraw")}</button> : <form className="mt-5 space-y-4" onSubmit={async (event) => { event.preventDefault(); if (await request("/api/account/consent", "POST", { accepted: true, policyVersion: STORAGE_POLICY_VERSION, locale })) { setConsent(true); setSuccess(t("account.renewed")); router.refresh(); } }}><label className="flex items-start gap-3 text-sm leading-relaxed"><input type="checkbox" required disabled={busy} className="mt-1 size-5 shrink-0 accent-primary" /><span>{t("storageAgreement")} <Link href="/privacy" className="underline underline-offset-4">{t("privacyLink")}</Link></span></label><button disabled={busy} type="submit" className={buttonClass}>{t("account.renew")}</button></form>}
      </section>
      {hasPassword && <section className="rounded-xl bg-white p-6"><h2 className="text-lg font-semibold">{t("basic.changePassword")}</h2><p className="mt-3 text-sm text-foreground-muted">{t("basic.passwordChangeHelp")}</p><form key={String(passwordChanged)} className="mt-5 space-y-4" onSubmit={async event => { event.preventDefault(); const fields = new FormData(event.currentTarget); if (fields.get("newPassword") !== fields.get("confirmPassword")) { setError(t("errors.passwordMismatch")); return; } if (await request("/api/account/password", "POST", { currentPassword: fields.get("currentPassword"), newPassword: fields.get("newPassword") })) { setPasswordChanged(value => !value); setSuccess(t("basic.passwordChanged")); } }}><label className="block text-sm font-medium">{t("basic.currentPassword")}<input name="currentPassword" type="password" autoComplete="current-password" required disabled={busy} className={inputClass} /></label><label className="block text-sm font-medium">{t("newPassword")}<input name="newPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required disabled={busy} className={inputClass} /></label><p className="text-sm text-foreground-muted">{t("passwordHelp")}</p><label className="block text-sm font-medium">{t("basic.confirmPassword")}<input name="confirmPassword" type="password" autoComplete="new-password" required disabled={busy} className={inputClass} /></label><SubmitButton busy={busy}>{t("basic.changePassword")}</SubmitButton></form></section>}
      <section className="rounded-xl bg-white p-6"><h2 className="text-lg font-semibold">{t("account.nextTitle")}</h2><p className="mt-3 text-foreground-muted">{t("account.nextDescription")}</p><div className="mt-5 flex flex-wrap gap-3"><Link href="/" className={buttonClass}>{t("account.continue")}</Link>{isAdmin && <Link href="/admin" className={secondaryClass}>{t("adminHome.title")}</Link>}</div></section>
      {!isAdmin && <section className="rounded-xl bg-white p-6"><h2 className="text-lg font-semibold">{t("account.deleteTitle")}</h2><p className="mt-3 leading-relaxed text-foreground-muted">{t("account.deleteDescription")}</p><button onClick={() => { setAction("delete"); setError(""); }} disabled={busy} className="focus-ring-custom mt-5 min-h-11 rounded-lg px-3 py-2 text-sm font-semibold text-red-800 underline underline-offset-4">{t("account.delete")}</button></section>}
      {action && <section aria-labelledby="confirm-title" className="rounded-xl bg-white p-6"><h2 id="confirm-title" className="text-lg font-semibold">{t(action === "delete" ? "account.deleteConfirmTitle" : "account.withdrawConfirmTitle")}</h2><p className="mt-3 leading-relaxed text-foreground-muted">{t(action === "delete" ? "account.deleteConfirm" : "account.withdrawConfirm")}</p><form onSubmit={destructive} className="mt-5 space-y-4"><label className="block text-sm font-medium">{t("basic.currentPassword")}<input autoFocus name="password" type="password" autoComplete="current-password" required disabled={busy} className={inputClass} /></label><SubmitButton busy={busy}>{t("confirm")}</SubmitButton><button type="button" disabled={busy} onClick={() => setAction(null)} className={`${secondaryClass} w-full`}>{t("cancel")}</button></form></section>}
    </div>
  </section>;
}
