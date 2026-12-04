"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { errorKey, FormStatus, inputClass, SubmitButton } from "./form-ui";
import PatternLock from "./PatternLock";

export default function AuthForm(_props: { mode: "admin-login"; adminMfaRequired?: boolean }) {
  void _props;
  const t = useTranslations("auth");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pattern, setPattern] = useState<number[]>([]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(""); setBusy(true);
    try {
      const response = await fetch("/api/auth/admin-pattern/sign-in", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: String(form.get("email") || "").trim(), pattern }) });
      if (!response.ok) { setError(t(errorKey(response.status === 429 ? "RATE_LIMITED" : "INVALID_ADMIN_PATTERN"))); setPattern([]); return; }
      router.push("/admin"); router.refresh();
    } catch { setError(t("errors.network")); }
    finally { setBusy(false); }
  }

  return <section>
    <h1 className="font-display text-3xl leading-tight font-semibold text-primary sm:text-4xl">{t("adminLogin.title")}</h1>
    <p className="mt-4 text-base leading-relaxed text-foreground-muted">{t("adminLogin.description")}</p>
    <div className="mt-8 rounded-xl border border-border bg-surface p-6 text-foreground sm:p-8"><form onSubmit={submit} className="space-y-5" aria-busy={busy}>
      <FormStatus error={error} />
      <label className="block text-sm font-medium">{t("email")}<input name="email" type="email" autoComplete="username" dir="ltr" maxLength={254} required className={inputClass} disabled={busy} /></label>
      <PatternLock value={pattern} onChange={setPattern} disabled={busy} label={t("adminLogin.patternLabel")} hint={t("adminLogin.patternHint")} selectedLabel={t("adminLogin.dotLabel")} clearLabel={t("adminLogin.clear")} />
      <SubmitButton busy={busy} disabled={pattern.length < 6}>{t("adminLogin.submit")}</SubmitButton>
    </form></div>
  </section>;
}
