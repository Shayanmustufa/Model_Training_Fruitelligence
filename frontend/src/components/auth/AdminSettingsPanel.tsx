"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import PatternLock from "./PatternLock";
import { FormStatus, SubmitButton } from "./form-ui";

export default function AdminSettingsPanel() {
  const t = useTranslations("auth");
  const [currentPattern, setCurrentPattern] = useState<number[]>([]);
  const [newPattern, setNewPattern] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch("/api/admin/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentPattern, newPattern }) });
      if (!response.ok) { setError(t(response.status === 401 ? "settings.patternIncorrect" : "settings.patternError")); return; }
      setCurrentPattern([]); setNewPattern([]); setSuccess(t("settings.patternSaved"));
    } catch { setError(t("errors.network")); } finally { setBusy(false); }
  }
  const lockText = { hint: t("adminLogin.patternHint"), selectedLabel: t("adminLogin.dotLabel"), clearLabel: t("adminLogin.clear") };
  return <section><Link href="/admin" className="focus-ring-custom inline-block py-2 text-sm text-primary underline underline-offset-4">{t("adminHome.title")}</Link><h1 className="mt-3 text-2xl font-semibold text-primary">{t("settings.title")}</h1>
    <div className="mt-6 rounded-xl border border-border bg-surface p-6 text-foreground sm:p-8"><p className="leading-relaxed text-foreground-muted">{t("settings.publicAccess")}</p></div>
    <form onSubmit={submit} className="mt-6 rounded-xl border border-border bg-surface p-6 text-foreground sm:p-8" aria-busy={busy}>
      <h2 className="text-xl font-semibold text-primary">{t("settings.patternTitle")}</h2><p className="mt-2 text-sm leading-relaxed text-foreground-muted">{t("settings.patternDescription")}</p>
      <div className="mt-6 grid gap-8 md:grid-cols-2"><PatternLock value={currentPattern} onChange={setCurrentPattern} disabled={busy} label={t("settings.currentPattern")} {...lockText} /><PatternLock value={newPattern} onChange={setNewPattern} disabled={busy} label={t("settings.newPattern")} {...lockText} /></div>
      <div className="mt-6"><FormStatus error={error} success={success} /><div className="mt-4"><SubmitButton busy={busy} disabled={currentPattern.length < 6 || newPattern.length < 6}>{t("settings.savePattern")}</SubmitButton></div></div>
    </form>
  </section>;
}
