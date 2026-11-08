"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { buttonClass, errorKey, FormStatus, secondaryClass } from "./form-ui";

export default function AdminSettingsPanel({ initialRequireLogin }: { initialRequireLogin: boolean }) {
  const t = useTranslations("auth");
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [requireLogin, setRequireLogin] = useState(initialRequireLogin);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function save(next: boolean) {
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch("/api/admin/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requireVisitorLogin: next }) });
      const data = await response.json();
      if (!response.ok) { setError(t(errorKey(data.code))); return; }
      setRequireLogin(data.requireVisitorLogin); setSuccess(t("settings.saved")); router.refresh();
    } catch { setError(t("errors.network")); }
    finally { setBusy(false); }
  }

  return <section><Link href="/admin" className="focus-ring-custom inline-block py-2 text-sm text-primary underline underline-offset-4">{t("adminHome.title")}</Link><h1 className="mt-3 text-2xl font-semibold text-primary">{t("settings.title")}</h1><p className="mt-3 text-foreground-muted">{t("settings.description")}</p><div className="mt-6 rounded-xl bg-white p-6 sm:p-8"><FormStatus error={error} success={success} /><div className="mt-4 flex items-start justify-between gap-5"><div><h2 id="access-label" className="text-lg font-semibold">{t("settings.requireLogin")}</h2><p id="access-description" className="mt-3 max-w-xl text-sm leading-relaxed text-foreground-muted">{t("settings.accessDescription")}</p></div><button type="button" role="switch" aria-checked={requireLogin} aria-labelledby="access-label" aria-describedby="access-description" disabled={busy} onClick={() => requireLogin ? save(false) : dialogRef.current?.showModal()} className={`focus-ring-custom mt-1 inline-flex h-11 w-16 shrink-0 items-center rounded-full p-1 transition-colors disabled:opacity-60 ${requireLogin ? "bg-primary" : "bg-foreground-muted/30"}`}><span className={`block size-8 rounded-full bg-white transition-transform ${requireLogin ? "translate-x-6 rtl:-translate-x-6" : "translate-x-0"}`} /></button></div><p className="mt-5 text-sm font-medium text-primary">{t(requireLogin ? "settings.enabled" : "settings.disabled")}</p></div>
      <dialog ref={dialogRef} aria-labelledby="access-confirm-title" aria-describedby="access-confirm-description" className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl bg-white p-6 text-foreground shadow-xl backdrop:bg-black/40"><h2 id="access-confirm-title" className="text-xl font-semibold">{t("settings.confirmTitle")}</h2><p id="access-confirm-description" className="mt-4 leading-relaxed text-foreground-muted">{t("settings.confirmDescription")}</p><div className="mt-6 flex flex-wrap justify-end gap-3"><button className={secondaryClass} onClick={() => dialogRef.current?.close()}>{t("cancel")}</button><button className={buttonClass} onClick={() => { dialogRef.current?.close(); void save(true); }}>{t("settings.confirmEnable")}</button></div></dialog>
    </section>;
}
