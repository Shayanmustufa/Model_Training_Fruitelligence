"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { authClient } from "@/lib/auth/client";
import { errorKey, FormStatus, inputClass, SubmitButton } from "./form-ui";

export default function AuthForm({ adminMfaRequired = false }: { mode: "admin-login"; adminMfaRequired?: boolean }) {
  const t = useTranslations("auth");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(""); setBusy(true);
    try {
      const result = await authClient.signIn.email({ email: String(form.get("email") || "").trim(), password: String(form.get("password") || ""), rememberMe: false });
      if (result.error) { setError(t(errorKey(result.error.code))); return; }
      const challenge = result.data && "twoFactorRedirect" in result.data && result.data.twoFactorRedirect;
      router.push(challenge ? "/admin/mfa" : "/admin"); router.refresh();
    } catch { setError(t("errors.network")); }
    finally { setBusy(false); }
  }

  return <section>
    <h1 className="font-display text-3xl leading-tight font-semibold text-primary sm:text-4xl">{t("adminLogin.title")}</h1>
    <p className="mt-4 text-base leading-relaxed text-foreground-muted">{t(adminMfaRequired ? "adminLogin.descriptionMfa" : "adminLogin.description")}</p>
    <div className="mt-8 rounded-xl bg-white p-6 sm:p-8"><form onSubmit={submit} className="space-y-5" aria-busy={busy}>
      <FormStatus error={error} />
      <label className="block text-sm font-medium">{t("email")}<input name="email" type="email" autoComplete="username" dir="ltr" maxLength={254} required className={inputClass} disabled={busy} /></label>
      <label className="block text-sm font-medium">{t("password")}<input name="password" type="password" autoComplete="current-password" maxLength={128} required className={inputClass} disabled={busy} /></label>
      <SubmitButton busy={busy}>{t("adminLogin.submit")}</SubmitButton>
    </form></div>
  </section>;
}
