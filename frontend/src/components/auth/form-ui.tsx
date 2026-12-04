"use client";

import { useTranslations } from "next-intl";
import { LoaderCircle } from "lucide-react";

export const inputClass = "mt-2 block min-h-12 w-full rounded-lg border border-primary/25 bg-surface px-3 py-3 text-base text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60";
export const buttonClass = "focus-ring-custom inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover disabled:cursor-wait disabled:opacity-60";
export const secondaryClass = "focus-ring-custom inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary/7 px-4 py-2.5 text-sm font-semibold text-primary hover:bg-primary/12 disabled:opacity-60";

export function FormStatus({ error, success }: { error?: string; success?: string }) {
  return <>{error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-800">{error}</p>}{success && <p role="status" className="rounded-lg bg-primary/7 px-4 py-3 text-sm leading-relaxed text-primary">{success}</p>}</>;
}

export function SubmitButton({ busy, disabled = false, children }: { busy: boolean; disabled?: boolean; children: React.ReactNode }) {
  const t = useTranslations("auth");
  return <button type="submit" disabled={busy || disabled} className={`${buttonClass} w-full`}>{busy && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}{busy ? t("working") : children}</button>;
}

export function errorKey(code?: string) {
  switch (code) {
    case "INVALID_EMAIL_OR_PASSWORD": case "INVALID_USERNAME_OR_PASSWORD": case "INVALID_PASSWORD": case "INVALID_ADMIN_PATTERN": return "errors.credentials";
    case "INVALID_USERNAME": case "USERNAME_UNAVAILABLE": case "USERNAME_TOO_SHORT": case "USERNAME_TOO_LONG": case "USERNAME_IS_INVALID": case "USERNAME_IS_ALREADY_TAKEN": case "USERNAME_ALREADY_EXISTS": case "USERNAME_RESERVED": return "errors.username";
    case "EMAIL_NOT_VERIFIED": return "errors.unverified";
    case "USER_ALREADY_EXISTS": case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL": return "errors.exists";
    case "PASSWORD_TOO_SHORT": case "PASSWORD_TOO_LONG": return "errors.password";
    case "INVALID_TOKEN": case "TOKEN_EXPIRED": return "errors.token";
    case "INVALID_CODE": case "INVALID_BACKUP_CODE": return "errors.code";
    case "TOO_MANY_REQUESTS": case "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE": case "ACCOUNT_TEMPORARILY_LOCKED": case "RATE_LIMITED": return "errors.rateLimit";
    case "CONSENT_REQUIRED": case "STORAGE_CONSENT_REQUIRED": return "errors.consent";
    case "ADMIN_DISABLED": case "FORBIDDEN": case "ADMIN_FORBIDDEN": case "ADMIN_ACCOUNT_PROTECTED": return "errors.forbidden";
    case "AUTH_UNAVAILABLE": return "errors.network";
    case "SESSION_EXPIRED": case "UNAUTHENTICATED": return "errors.credentials";
    case "MFA_REQUIRED": return "errors.code";
    default: return "errors.generic";
  }
}
