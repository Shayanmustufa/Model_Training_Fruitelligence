import { AccessError } from "./policy";

/** Require a browser's exact configured origin for custom cookie-authenticated mutations. */
export function assertSameOrigin(request: Request, baseURL: string): void {
  const configuredOrigin = new URL(baseURL).origin;
  if (request.headers.get("origin") !== configuredOrigin || request.headers.get("sec-fetch-site") === "cross-site") {
    throw new AccessError("ADMIN_FORBIDDEN");
  }
}

export const PRIVATE_HEADERS = { "Cache-Control": "private, no-store", "Vary": "Cookie" };

/** Used only at the HTTP boundary; internal Better Auth calls retain their server-side token. */
export function stripSessionSecrets(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const result = { ...value } as Record<string, unknown>;
  delete result.token;
  if (result.session && typeof result.session === "object" && !Array.isArray(result.session)) {
    const session = { ...result.session } as Record<string, unknown>;
    delete session.token;
    delete session.ipAddress;
    delete session.userAgent;
    result.session = session;
  }
  return result;
}
