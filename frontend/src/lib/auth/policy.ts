export const STORAGE_POLICY_VERSION = "health-history-v1";
export const ADMIN_SESSION_SECONDS = 60 * 60 * 8;
export const ADMIN_IDLE_SECONDS = 60 * 30;
export const MIN_PASSWORD_LENGTH = 12;
// Visitor sessions were disabled on Nov 10. Require a fresh restoration login;
// do not revoke existing administrator sessions or rotate the shared secret.
export const PUBLIC_AUTH_RESTORED_AT = new Date("2026-11-12T00:00:00.000Z");

const RESERVED_USERNAMES = new Set(["admin", "administrator", "root", "system", "support", "moderator", "owner", "api", "auth", "null", "undefined", "agrovisoon", "fruitelligence"]);
export function validUsername(value: string): boolean {
  return /^[a-z0-9_]{3,30}$/.test(value) && !RESERVED_USERNAMES.has(value);
}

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
