"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import QRCode from "qrcode";
import { authClient } from "@/lib/auth/client";
import { buttonClass, errorKey, FormStatus, inputClass, secondaryClass, SubmitButton } from "./form-ui";

export default function MfaPanel({ enrollmentRequired, returnTo = "/admin" }: { enrollmentRequired: boolean; returnTo?: "/admin" | "/account" }) {
  const t = useTranslations("auth");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [uri, setUri] = useState("");
  const [qr, setQr] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [verified, setVerified] = useState(false);
  const [backupMode, setBackupMode] = useState(false);

  useEffect(() => {
    if (!uri) return;
    let active = true;
    QRCode.toDataURL(uri, { width: 240, margin: 2, errorCorrectionLevel: "M" }).then((value) => { if (active) setQr(value); }).catch(() => { /* The manual setup key remains available. */ });
    return () => { active = false; };
  }, [uri]);

  function finish() {
    setBackupCodes([]); setUri(""); setQr("");
    router.replace(returnTo); router.refresh();
  }

  async function enroll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const password = String(new FormData(event.currentTarget).get("password") || "");
      const result = await authClient.twoFactor.enable({ password });
      if (result.error) { setError(t(errorKey(result.error.code))); return; }
      if (result.data?.method !== "totp" || !result.data.totpURI || !result.data.backupCodes?.length) { setError(t("errors.generic")); return; }
      setUri(result.data.totpURI); setBackupCodes(result.data.backupCodes);
    } catch { setError(t("errors.network")); }
    finally { setBusy(false); }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const code = String(new FormData(event.currentTarget).get("code") || "").trim();
      const result = backupMode ? await authClient.twoFactor.verifyBackupCode({ code, trustDevice: false }) : await authClient.twoFactor.verifyTotp({ code, trustDevice: false });
      if (result.error) { setError(t(errorKey(result.error.code))); return; }
      if (enrollmentRequired) { setVerified(true); setUri(""); setQr(""); }
      else finish();
    } catch { setError(t("errors.network")); }
    finally { setBusy(false); }
  }

  const setupKey = uri ? new URL(uri).searchParams.get("secret") || "" : "";

  return <section><h1 className="text-2xl font-semibold text-primary">{t(enrollmentRequired ? "mfa.enrollTitle" : "mfa.verifyTitle")}</h1><p className="mt-3 leading-relaxed text-foreground-muted">{t(enrollmentRequired ? "mfa.enrollDescription" : "mfa.verifyDescription")}</p><div className="mt-6 space-y-5 rounded-xl bg-white p-6 sm:p-8"><FormStatus error={error} success={success} />
    {enrollmentRequired && !uri && !verified && <form onSubmit={enroll} className="space-y-5"><label className="block text-sm font-medium">{t("password")}<input name="password" type="password" autoComplete="current-password" required disabled={busy} className={inputClass} /></label><SubmitButton busy={busy}>{t("mfa.startSetup")}</SubmitButton></form>}
    {uri && !verified && <div><h2 className="text-lg font-semibold">{t("mfa.scanTitle")}</h2><p className="mt-3 text-sm leading-relaxed text-foreground-muted">{t("mfa.scanDescription")}</p>{qr && <Image unoptimized src={qr} width={240} height={240} alt={t("mfa.qrAlt")} className="mx-auto my-5 max-w-full" />}<details className="mt-4 rounded-lg bg-background-light p-4"><summary className="cursor-pointer text-sm font-medium">{t("mfa.manualSetup")}</summary><p className="mt-3 text-sm">{t("mfa.setupKey")}</p><p dir="ltr" className="mt-2 break-all font-mono text-sm select-all">{setupKey}</p></details></div>}
    {(!enrollmentRequired || uri) && !verified && <form onSubmit={verify} className="space-y-5"><label className="block text-sm font-medium">{t(backupMode ? "mfa.backupCode" : "mfa.code")}<input key={String(backupMode)} name="code" autoComplete="one-time-code" inputMode={backupMode ? "text" : "numeric"} pattern={backupMode ? undefined : "[0-9]{6}"} minLength={backupMode ? undefined : 6} maxLength={backupMode ? 64 : 6} dir="ltr" required disabled={busy} className={`${inputClass} text-center tracking-widest`} /></label><SubmitButton busy={busy}>{t("mfa.verify")}</SubmitButton>{!enrollmentRequired && <button type="button" disabled={busy} className={`${secondaryClass} w-full`} onClick={() => { setBackupMode(!backupMode); setError(""); }}>{t(backupMode ? "mfa.useAuthenticator" : "mfa.useBackup")}</button>}</form>}
    {verified && <section><h2 className="text-lg font-semibold">{t("mfa.recoveryTitle")}</h2><p className="mt-3 text-sm leading-relaxed text-foreground-muted">{t("mfa.recoveryDescription")}</p><ul dir="ltr" className="mt-5 grid grid-cols-1 gap-2 rounded-lg bg-background-light p-4 text-center font-mono text-sm sm:grid-cols-2">{backupCodes.map((code) => <li key={code} className="select-all break-all py-1">{code}</li>)}</ul><button type="button" className={`${secondaryClass} mt-4 w-full`} onClick={async () => { try { await navigator.clipboard.writeText(backupCodes.join("\n")); setSuccess(t("mfa.copied")); } catch { setError(t("mfa.copyFailed")); } }}>{t("mfa.copyCodes")}</button><form className="mt-5 space-y-5" onSubmit={(event) => { event.preventDefault(); finish(); }}><label className="flex items-start gap-3 text-sm leading-relaxed"><input type="checkbox" required className="mt-1 size-5 shrink-0 accent-primary" /><span>{t("mfa.savedCodes")}</span></label><button type="submit" className={`${buttonClass} w-full`}>{t("mfa.finish")}</button></form></section>}
    <p className="text-sm leading-relaxed text-foreground-muted">{t("mfa.noTrustedDevice")}</p>
  </div></section>;
}
