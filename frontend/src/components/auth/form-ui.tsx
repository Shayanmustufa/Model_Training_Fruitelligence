"use client";

import { useTranslations } from "next-intl";
import { LoaderCircle } from "lucide-react";

export const inputClass = "mt-2 block min-h-12 w-full rounded-lg border border-primary/25 bg-white px-3 py-3 text-base text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60";
export const buttonClass = "focus-ring-custom inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:cursor-wait disabled:opacity-60";
export const secondaryClass = "focus-ring-custom inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary/7 px-4 py-2.5 text-sm font-semibold text-primary hover:bg-primary/12 disabled:opacity-60";

export function FormStatus({ error, success }: { error?: string; success?: string }) {
  return <>{error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-800">{error}</p>}{success && <p role="status" className="rounded-lg bg-primary/7 px-4 py-3 text-sm leading-relaxed text-primary">{success}</p>}</>;
}

export function SubmitButton({ busy, children }: { busy: boolean; children: React.ReactNode }) {
  const t = useTranslations("auth");
  return <button type="submit" disabled={busy} className={`${buttonClass} w-full`}>{busy && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}{busy ? t("working") : children}</button>;
}

export function errorKey(code?: string) {
  switch (code) {
    case "INVALID_EMAIL_OR_PASSWORD": case "INVALID_PASSWORD": return "errors.credentials";
    case "EMAIL_NOT_VERIFIED": return "errors.unverified";
    case "USER_ALREADY_EXISTS": case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL": return "errors.exists";
    case "PASSWORD_TOO_SHORT": case "PASSWORD_TOO_LONG": return "errors.password";
    case "INVALID_TOKEN": case "TOKEN_EXPIRED": return "errors.token";
    case "INVALID_CODE": case "INVALID_BACKUP_CODE": return "errors.code";
    case "TOO_MANY_REQUESTS": case "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE": case "ACCOUNT_TEMPORARILY_LOCKED": case "RATE_LIMITED": return "errors.rateLimit";
    case "CONSENT_REQUIRED": case "STORAGE_CONSENT_REQUIRED": return "errors.consent";
    case "ADMIN_DISABLED": case "FORBIDDEN": case "ADMIN_FORBIDDEN": case "ADMIN_ACCOUNT_PROTECTED": return "errors.forbidden";
    case "GOOGLE_UNAVAILABLE": case "PROVIDER_NOT_FOUND": return "errors.googleUnavailable";
    case "access_denied": return "errors.googleCancelled";
    case "signup_disabled": return "errors.googleRegister";
    case "account_not_linked": case "ACCOUNT_NOT_LINKED": case "email_does_not_match": return "errors.googleLink";
    case "EMAIL_UNAVAILABLE": case "AUTH_UNAVAILABLE": case "OAUTH_ONBOARDING_FAILED": return "errors.network";
    case "SESSION_EXPIRED": case "UNAUTHENTICATED": return "errors.credentials";
    case "MFA_REQUIRED": return "errors.code";
    default: return "errors.generic";
  }
}
