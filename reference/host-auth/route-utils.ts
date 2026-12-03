import { AccessError } from "./policy";
import { AccountError } from "./account-service";
import { PRIVATE_HEADERS, assertSameOrigin } from "./http";

export function json(value: unknown, status = 200) { return Response.json(value, { status, headers: PRIVATE_HEADERS }); }

export async function body(request: Request): Promise<Record<string, unknown>> {
  assertSameOrigin(request, process.env.BETTER_AUTH_URL || "http://localhost:3000");
  if (Number(request.headers.get("content-length") || 0) > 4096) throw new AccountError("REQUEST_TOO_LARGE", 413);
  const text = await request.text();
  if (text.length > 4096) throw new AccountError("REQUEST_TOO_LARGE", 413);
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new AccountError("INVALID_REQUEST"); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new AccountError("INVALID_REQUEST");
  return value as Record<string, unknown>;
}

export function failure(error: unknown) {
  if (error instanceof AccountError) return json({ code: error.code }, error.status);
  if (error instanceof AccessError) return json({ code: error.code }, error.code === "UNAUTHENTICATED" ? 401 : error.code === "AUTH_UNAVAILABLE" ? 503 : 403);
  return json({ code: "AUTH_UNAVAILABLE" }, 503);
}
