import { timingSafeEqual } from "node:crypto";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import * as authSchema from "../db/auth-schema";
import { adminAccounts } from "../db/schema";
import type { AuthDatabase } from "./config";

export const MIN_PATTERN_DOTS = 6;
export const MAX_PATTERN_DOTS = 9;

export function normalizePattern(value: unknown): string | null {
  if (!Array.isArray(value) || value.length < MIN_PATTERN_DOTS || value.length > MAX_PATTERN_DOTS) return null;
  if (value.some((dot) => !Number.isInteger(dot) || dot < 1 || dot > 9)) return null;
  if (new Set(value).size !== value.length) return null;
  return value.join("-");
}

function matchesRecoveryPattern(pattern: string): boolean {
  const recovery = normalizePattern(process.env.ADMIN_RECOVERY_PATTERN?.split("-").map(Number));
  if (!recovery) return false;
  const entered = Buffer.from(pattern);
  const expected = Buffer.from(recovery);
  return entered.length === expected.length && timingSafeEqual(entered, expected);
}

export async function verifyAdminPattern(hash: string | null, pattern: string, verify: (input: { hash: string; password: string }) => Promise<boolean>) {
  return matchesRecoveryPattern(pattern) || (!!hash && await verify({ hash, password: pattern }));
}

export function adminPatternPlugin(db: AuthDatabase) {
  return {
    id: "admin-pattern",
    endpoints: {
      signInAdminPattern: createAuthEndpoint("/admin-pattern/sign-in", {
        method: "POST",
        body: z.object({ email: z.string().email().max(254), pattern: z.array(z.number().int().min(1).max(9)).min(MIN_PATTERN_DOTS).max(MAX_PATTERN_DOTS) }),
      }, async (ctx) => {
        const pattern = normalizePattern(ctx.body.pattern);
        const email = ctx.body.email.trim().toLowerCase();
        const denied = () => new APIError("UNAUTHORIZED", { code: "INVALID_ADMIN_PATTERN", message: "INVALID_ADMIN_PATTERN" });
        if (!pattern) throw denied();
        const [account] = await db.select({ user: authSchema.user, patternHash: adminAccounts.patternHash })
          .from(authSchema.user)
          .innerJoin(adminAccounts, eq(adminAccounts.userId, authSchema.user.id))
          .where(and(eq(authSchema.user.email, email), eq(authSchema.user.emailVerified, true), eq(adminAccounts.enabled, true)))
          .limit(1);
        if (!account || !await verifyAdminPattern(account.patternHash, pattern, ctx.context.password.verify)) throw denied();
        const session = await ctx.context.internalAdapter.createSession(account.user.id, true);
        if (!session) throw new APIError("INTERNAL_SERVER_ERROR", { code: "SESSION_CREATION_FAILED", message: "SESSION_CREATION_FAILED" });
        await setSessionCookie(ctx, { session, user: account.user }, true);
        return ctx.json({ ok: true });
      }),
    },
  };
}
