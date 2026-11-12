import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { isAPIError } from "better-auth/api";
import type { Auth, AuthDatabase, RegistrationInput } from "./config";
import { rateLimit } from "../db/auth-schema";
import { assertSameOrigin, PRIVATE_HEADERS } from "./http";
import { AccessError, MIN_PASSWORD_LENGTH, STORAGE_POLICY_VERSION, validUsername } from "./policy";

/** Injected dependencies keep real Better Auth + database route tests isolated. */
export function createRegistrationHandler({ getAuth, getDb, baseURL }: { getAuth: () => Auth; getDb: () => AuthDatabase; baseURL: () => string }) {
  return async (request: Request): Promise<Response> => {
    const respond = (code: string, status: number) => Response.json({ code }, { status, headers: PRIVATE_HEADERS });
    try {
      assertSameOrigin(request, baseURL());
      if (!request.headers.get("content-type")?.startsWith("application/json")) return respond("INVALID_REGISTRATION", 400);
      // Stream-bound the body even when Content-Length is missing or forged.
      const reader = request.body?.getReader();
      if (!reader) return respond("INVALID_REGISTRATION", 400);
      let bytes = 0;
      let text = "";
      const decoder = new TextDecoder();
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > 4096) { await reader.cancel(); return respond("REQUEST_TOO_LARGE", 413); }
        text += decoder.decode(chunk.value, { stream: true });
      }
      text += decoder.decode();
      let input: Record<string, unknown>;
      try { input = JSON.parse(text); } catch { return respond("INVALID_REGISTRATION", 400); }
      if (!input || Array.isArray(input) || typeof input !== "object" || Object.keys(input).some((key) => !["username", "password", "storageConsent", "policyVersion", "locale"].includes(key))) return respond("INVALID_REGISTRATION", 400);
      if (typeof input.username !== "string" || !validUsername(input.username) || typeof input.password !== "string" || input.password.length < MIN_PASSWORD_LENGTH || input.password.length > 128 || input.storageConsent !== true || input.policyVersion !== STORAGE_POLICY_VERSION || !["en", "ur", "ar"].includes(input.locale as string)) return respond("INVALID_REGISTRATION", 400);
      const db = getDb();
      const now = Date.now();
      const key = `registration:${createHash("sha256").update(request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown").digest("hex")}`;
      // Atomic counter: concurrent requests cannot all pass a preflight read.
      const [limit] = await db.insert(rateLimit).values({ key, count: 1, lastRequest: now }).onConflictDoUpdate({
        target: rateLimit.key,
        set: {
          count: sql`CASE WHEN ${rateLimit.lastRequest} < ${now - 600_000} THEN 1 ELSE ${rateLimit.count} + 1 END`,
          lastRequest: sql`CASE WHEN ${rateLimit.lastRequest} < ${now - 600_000} THEN ${now} ELSE ${rateLimit.lastRequest} END`,
        },
      }).returning({ count: rateLimit.count });
      if (limit.count > 5) return respond("TOO_MANY_REQUESTS", 429);
      await getAuth().register(input as RegistrationInput);
      return Response.json({ ok: true }, { status: 201, headers: PRIVATE_HEADERS });
    } catch (error) {
      if (error instanceof AccessError) return respond("FORBIDDEN", 403);
      if (isAPIError(error) && error.statusCode >= 400 && error.statusCode < 500) {
        const code = error.body?.code;
        if (code === "USERNAME_IS_ALREADY_TAKEN" || code === "FAILED_TO_CREATE_USER") return respond("USERNAME_UNAVAILABLE", 409);
        return respond("INVALID_REGISTRATION", 400);
      }
      return respond("REGISTRATION_UNAVAILABLE", 503);
    }
  };
}
