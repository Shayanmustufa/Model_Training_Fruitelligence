// Public onboarding is intentionally unavailable. Share this policy between
// Better Auth hooks and the HTTP boundary, before database configuration loads.
const ADMIN_AUTH_ENDPOINTS = new Set([
  "/sign-in/email", "/get-session", "/sign-out",
  "/two-factor/enable", "/two-factor/verify-totp", "/two-factor/verify-backup-code",
]);

export function isAllowedAuthEndpoint(path: string): boolean {
  return ADMIN_AUTH_ENDPOINTS.has(path);
}
