import { betterAuth } from "better-auth";
import { APIError, addOAuthServerContext, createAuthMiddleware, getAuthoritativeSessionFromCtx, getOAuthState, isAPIError } from "better-auth/api";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { twoFactor } from "better-auth/plugins";
import { and, eq, sql } from "drizzle-orm";
import type { getDb } from "../db";
import * as authSchema from "../db/auth-schema";
import * as appSchema from "../db/schema";
import { ADMIN_IDLE_SECONDS, ADMIN_SESSION_SECONDS, MIN_PASSWORD_LENGTH, STORAGE_POLICY_VERSION, authLocale, type AuthLocale } from "./policy";
import { authOrigins } from "./origins";

export type AuthDatabase = ReturnType<typeof getDb>;
export type AuthEmail = { to: string; url: string; kind: "verification" | "reset"; locale?: AuthLocale };
export interface AuthConfiguration {
  db: AuthDatabase;
  baseURL: string;
  secret: string;
  production?: boolean;
  sendMail: (message: AuthEmail) => Promise<void>;
  ensureEmailConfigured?: () => void;
  adminMfaRequired?: boolean;
  google?: { clientId: string; clientSecret: string };
}

export function createAuth(configuration: AuthConfiguration) {
  const { db, baseURL, secret, sendMail } = configuration;
  if (secret.length < 32) throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters.");
  const origin = new URL(baseURL).origin;
  if (configuration.production && !origin.startsWith("https://")) throw new Error("Production authentication requires HTTPS.");
  return betterAuth({
    appName: "Agrovisoon FYP",
    baseURL: origin,
    basePath: "/api/auth",
    secret,
    trustedOrigins: authOrigins(origin, process.env.BETTER_AUTH_ADDITIONAL_ORIGINS),
    logger: { disabled: true },
    socialProviders: configuration.google ? { google: { ...configuration.google, disableImplicitSignUp: true } } : {},
    onAPIError: { errorURL: `${origin}/login` },
    database: drizzleAdapter(db, { provider: "pg", schema: authSchema, transaction: true }),
    advanced: {
      useSecureCookies: configuration.production ?? false,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: configuration.production ?? false },
      database: { generateId: "uuid" },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      autoSignIn: false,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 60 * 30,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => { await sendMail({ to: user.email, url, kind: "reset" }); },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: false,
      expiresIn: 60 * 60,
      sendVerificationEmail: async ({ user, url }, request) => {
        const locale = request ? authLocale(request.headers.get("cookie")?.match(/(?:^|;\s*)NEXT_LOCALE=(en|ur|ar)(?:;|$)/)?.[1]) : "en";
        await sendMail({ to: user.email, url, kind: "verification", locale });
      },
    },
    user: { deleteUser: { enabled: false } },
    account: { accountLinking: { enabled: false } },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 3 },
        "/request-password-reset": { window: 60, max: 3 },
        "/send-verification-email": { window: 60, max: 3 },
        "/two-factor/*": { window: 60, max: 5 },
      },
    },
    session: {
      expiresIn: ADMIN_SESSION_SECONDS,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
      additionalFields: {
        adminMfaVerifiedAt: { type: "date", required: false, input: false },
        adminLastSeenAt: { type: "date", required: false, input: false },
      },
    },
    plugins: configuration.adminMfaRequired ? [twoFactor({ issuer: "Agrovisoon FYP", skipVerificationOnEnable: false, allowPasswordless: false, backupCodeOptions: { storeBackupCodes: "encrypted" } })] : [],
    databaseHooks: {
      user: { create: {
        before: async (value, ctx) => {
          if (ctx?.path !== "/callback/:id") return;
          const state = await getOAuthState();
          if (state?.serverContext?.storageConsent !== STORAGE_POLICY_VERSION) {
            throw new APIError("BAD_REQUEST", { code: "STORAGE_CONSENT_REQUIRED", message: "STORAGE_CONSENT_REQUIRED" });
          }
          if (!value.emailVerified) throw new APIError("FORBIDDEN", { code: "EMAIL_NOT_VERIFIED", message: "EMAIL_NOT_VERIFIED" });
        },
        after: async (value, ctx) => {
          if (ctx?.path !== "/callback/:id") return;
          const state = await getOAuthState();
          // Better Auth queues create.after until its user/account transaction commits.
          try {
            await db.transaction(async (tx) => {
              const [visitor] = await tx.insert(appSchema.visitors).values({ userId: value.id, locale: authLocale(state?.serverContext?.locale) }).onConflictDoNothing({ target: appSchema.visitors.userId }).returning();
              if (visitor) await tx.insert(appSchema.consents).values({ visitorId: visitor.id, purpose: "health_history", policyVersion: STORAGE_POLICY_VERSION });
            });
          } catch {
            // Roll back this new identity when possible. Never delete an identity
            // concurrently used by a successfully issued session.
            await db.delete(authSchema.user).where(and(eq(authSchema.user.id, value.id), sql`not exists (select 1 from ${authSchema.session} where ${authSchema.session.userId} = ${value.id})`)).catch(() => undefined);
            throw new APIError("SERVICE_UNAVAILABLE", { code: "OAUTH_ONBOARDING_FAILED", message: "OAUTH_ONBOARDING_FAILED" });
          }
        },
      } },
      session: { create: { before: async (value) => {
        const createdAt = value.createdAt ?? new Date();
        const limit = createdAt.getTime() + ADMIN_SESSION_SECONDS * 1000;
        return { data: { ...value, expiresAt: new Date(Math.min(value.expiresAt.getTime(), limit)), adminMfaVerifiedAt: null, adminLastSeenAt: createdAt } };
      } } },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-in/social") {
          if (ctx.body?.provider !== "google" || !configuration.google) throw new APIError("SERVICE_UNAVAILABLE", { code: "GOOGLE_UNAVAILABLE", message: "GOOGLE_UNAVAILABLE" });
          // Only the state-bound redirect flow can provision consented accounts.
          if (ctx.body.idToken) throw new APIError("BAD_REQUEST", { code: "OAUTH_REDIRECT_REQUIRED", message: "OAUTH_REDIRECT_REQUIRED" });
          if (ctx.body.requestSignUp === true) {
            const data = ctx.body.additionalData;
            if (data?.storageConsent !== true || data?.policyVersion !== STORAGE_POLICY_VERSION) throw new APIError("BAD_REQUEST", { code: "STORAGE_CONSENT_REQUIRED", message: "STORAGE_CONSENT_REQUIRED" });
            if (!["en", "ur", "ar"].includes(data.locale)) throw new APIError("BAD_REQUEST", { code: "INVALID_LOCALE", message: "INVALID_LOCALE" });
            await addOAuthServerContext({ storageConsent: STORAGE_POLICY_VERSION, locale: data.locale });
          }
        }
        if (["/sign-up/email", "/request-password-reset", "/send-verification-email"].includes(ctx.path)) {
          try { configuration.ensureEmailConfigured?.(); }
          catch { throw new APIError("SERVICE_UNAVAILABLE", { code: "EMAIL_UNAVAILABLE", message: "EMAIL_UNAVAILABLE" }); }
        }
        if (ctx.path === "/sign-up/email") {
          if (ctx.body?.storageConsent !== true || ctx.body?.policyVersion !== STORAGE_POLICY_VERSION) {
            throw new APIError("BAD_REQUEST", { code: "STORAGE_CONSENT_REQUIRED", message: "STORAGE_CONSENT_REQUIRED" });
          }
          if (ctx.body.locale !== undefined && !["en", "ur", "ar"].includes(ctx.body.locale)) throw new APIError("BAD_REQUEST", { code: "INVALID_LOCALE", message: "INVALID_LOCALE" });
        }
        if (ctx.path.startsWith("/two-factor/")) {
          if (ctx.body?.trustDevice === true || ctx.body?.disableSession === true || (ctx.path === "/two-factor/enable" && ctx.body?.method === "otp")) {
            throw new APIError("BAD_REQUEST", { code: "MFA_POLICY", message: "MFA_POLICY" });
          }
          if (ctx.path === "/two-factor/send-otp" || ctx.path === "/two-factor/verify-otp") throw new APIError("FORBIDDEN", { code: "MFA_POLICY", message: "MFA_POLICY" });
        }
        // Enforce administrator session deadlines even when a caller accesses
        // provider endpoints directly, without going through our page guards.
        const sessionDependent = ctx.path.startsWith("/two-factor/") || ["/get-session", "/update-user", "/change-password", "/change-email", "/update-session", "/list-sessions", "/revoke-session", "/revoke-sessions", "/revoke-other-sessions", "/delete-user"].includes(ctx.path);
        if (sessionDependent) {
          const account = await getAuthoritativeSessionFromCtx(ctx);
          if (account) {
            const [admin] = await db.select().from(appSchema.adminAccounts).where(and(eq(appSchema.adminAccounts.userId, account.user.id), eq(appSchema.adminAccounts.enabled, true))).limit(1);
            if (admin) {
              const [stored] = await db.select().from(authSchema.session).where(eq(authSchema.session.id, account.session.id)).limit(1);
              const now = Date.now();
              if (!stored || now - stored.createdAt.getTime() >= ADMIN_SESSION_SECONDS * 1000 || !stored.adminLastSeenAt || now - stored.adminLastSeenAt.getTime() >= ADMIN_IDLE_SECONDS * 1000) {
                if (stored) await db.delete(authSchema.session).where(eq(authSchema.session.id, stored.id));
                throw new APIError("UNAUTHORIZED", { code: "SESSION_EXPIRED", message: "SESSION_EXPIRED" });
              }
              if (ctx.path === "/two-factor/disable") throw new APIError("FORBIDDEN", { code: "ADMIN_MFA_REQUIRED", message: "ADMIN_MFA_REQUIRED" });
              if (ctx.path.startsWith("/two-factor/") && !["/two-factor/verify-totp", "/two-factor/verify-backup-code"].includes(ctx.path) && !stored.adminMfaVerifiedAt && account.user.twoFactorEnabled) {
                throw new APIError("FORBIDDEN", { code: "MFA_REQUIRED", message: "MFA_REQUIRED" });
              }
            }
          }
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        const result = ctx.context.returned;
        if (isAPIError(result)) return;
        if (ctx.path === "/sign-up/email" && result && typeof result === "object" && "user" in result) {
          // Duplicate signups return synthetic IDs; require the exact persisted account.
          const returnedUser = result.user as { id?: string } | undefined;
          if (!returnedUser?.id) return;
          const [created] = await db.select({ id: authSchema.user.id }).from(authSchema.user).where(and(eq(authSchema.user.id, returnedUser.id), eq(authSchema.user.email, String(ctx.body.email).toLowerCase()))).limit(1);
          if (created) await db.transaction(async (tx) => {
            const [visitor] = await tx.insert(appSchema.visitors).values({ userId: created.id, locale: authLocale(ctx.body.locale) }).onConflictDoNothing({ target: appSchema.visitors.userId }).returning();
            if (visitor) await tx.insert(appSchema.consents).values({ visitorId: visitor.id, purpose: "health_history", policyVersion: STORAGE_POLICY_VERSION });
          });
        }
        if (!["/two-factor/verify-totp", "/two-factor/verify-backup-code"].includes(ctx.path)) return;
        if (!result || typeof result !== "object" || !("token" in result) || typeof result.token !== "string") return;
        // Enrollment rotates the session before valid() returns its old token.
        // The new authoritative session always wins over the response token.
        const active = ctx.context.newSession?.session;
        const token = active?.token ?? result.token;
        const now = new Date();
        await db.update(authSchema.session).set({ adminMfaVerifiedAt: now, adminLastSeenAt: now })
          .where(and(eq(authSchema.session.token, token), sql`exists (select 1 from ${authSchema.user} u join ${appSchema.adminAccounts} a on a.user_id = u.id join ${authSchema.twoFactor} f on f.user_id = u.id where u.id = ${authSchema.session.userId} and u.email_verified = true and u.two_factor_enabled = true and a.enabled = true and f.verified = true)`));
      }),
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type CurrentAccount = NonNullable<Awaited<ReturnType<Auth["api"]["getSession"]>>>;
