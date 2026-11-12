// Shared by the HTTP boundary and Better Auth hooks; MFA/password onboarding disabled.
const AUTH_ENDPOINTS = new Set([
  "/admin-pattern/sign-in", "/sign-in/username", "/get-session", "/sign-out",
]);
export function isAllowedAuthEndpoint(path: string): boolean {
  return AUTH_ENDPOINTS.has(path);
}
