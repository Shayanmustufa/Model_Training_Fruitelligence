export const STORAGE_POLICY_VERSION = "health-history-v1";
export const ADMIN_SESSION_SECONDS = 60 * 60 * 8;
export const ADMIN_IDLE_SECONDS = 60 * 30;
export const MIN_PASSWORD_LENGTH = 12;

export type AccessErrorCode = "UNAUTHENTICATED" | "MFA_REQUIRED" | "ADMIN_FORBIDDEN" | "AUTH_UNAVAILABLE";

export class AccessError extends Error {
  constructor(public readonly code: AccessErrorCode) {
    super(code);
    this.name = "AccessError";
  }
}

export type AuthLocale = "en" | "ur" | "ar";
export function authLocale(value: unknown): AuthLocale {
  return value === "ur" || value === "ar" ? value : "en";
}

export function safeReturnPath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f\u007f]/u.test(value)) return fallback;
  return value;
}
