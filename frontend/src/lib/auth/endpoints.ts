// Shared by the HTTP boundary and Better Auth hooks; MFA/password onboarding disabled.
const AUTH_ENDPOINTS = new Set([
  "/sign-in/email", "/get-session", "/sign-out", "/sign-in/social",
  "/callback/google", "/callback/:id",
]);
export function isAllowedAuthEndpoint(path: string): boolean {
  return AUTH_ENDPOINTS.has(path);
}
