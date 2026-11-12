import { AsyncLocalStorage } from "node:async_hooks";
import { betterAuth } from "better-auth";
import { APIError, addOAuthServerContext, createAuthMiddleware, getAuthoritativeSessionFromCtx, getOAuthState } from "better-auth/api";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { and, eq, sql } from "drizzle-orm";
import type { getDb } from "../db";
import * as authSchema from "../db/auth-schema";
import * as appSchema from "../db/schema";
import { ADMIN_IDLE_SECONDS, ADMIN_SESSION_SECONDS, MIN_PASSWORD_LENGTH, PUBLIC_AUTH_RESTORED_AT, STORAGE_POLICY_VERSION, authLocale, type AuthLocale } from "./policy";
import { authOrigins } from "./origins";
import { isAllowedAuthEndpoint } from "./endpoints";

export type AuthDatabase = ReturnType<typeof getDb>;
export type AuthEmail = { to: string; url: string; kind: "verification" | "reset"; locale?: AuthLocale };
export interface AuthConfiguration {
  db: AuthDatabase;
  baseURL: string;
  secret: string;
  production?: boolean;
  sendMail: (message: AuthEmail) => Promise<void>;
  ensureEmailConfigured?: () => void;
  /** Compatibility input only; application MFA is excluded regardless of legacy flags. */
  adminMfaRequired?: boolean;
  google?: { clientId: string; clientSecret: string };
}

export function createAuth(configuration: AuthConfiguration) {
  const { db, baseURL, secret } = configuration;
  if (secret.length < 32) throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters.");
  const origin = new URL(baseURL).origin;
  if (configuration.production && !origin.startsWith("https://")) throw new Error("Production authentication requires HTTPS.");
  // Better Auth 1.7.18 queues create.after until after commit. Capture the
  // real Drizzle transaction so account.create.before can atomically provision
  // visitor consent after the user insert, before the identity becomes visible.
  type Transaction = Parameters<Parameters<AuthDatabase["transaction"]>[0]>[0];
  const onboardingTransaction = new AsyncLocalStorage<Transaction>();
  const transactionalDb = new Proxy(db, {
    get(target, property) {
      if (property === "transaction") return (callback: (tx: Transaction) => Promise<unknown>) =>
        target.transaction((tx) => onboardingTransaction.run(tx, () => callback(tx)));
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  async function requireAgreement() {
    const state = await getOAuthState();
    if (state?.serverContext?.storageConsent !== STORAGE_POLICY_VERSION || state.requestSignUp !== true) {
      throw new APIError("BAD_REQUEST", { code: "STORAGE_CONSENT_REQUIRED", message: "STORAGE_CONSENT_REQUIRED" });
    }
    return state;
  }
  return betterAuth({
    appName: "Agrovisoon FYP",
    baseURL: origin,
    basePath: "/api/auth",
    secret,
    trustedOrigins: authOrigins(origin, process.env.BETTER_AUTH_ADDITIONAL_ORIGINS),
    logger: { disabled: true },
    socialProviders: configuration.google ? { google: { ...configuration.google, disableImplicitSignUp: true, requireEmailVerification: true } } : {},
    onAPIError: { errorURL: `${origin}/login` },
    database: drizzleAdapter(transactionalDb, { provider: "pg", schema: authSchema, transaction: true }),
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
      disableSignUp: true,
    },
    emailVerification: { sendOnSignUp: false, sendOnSignIn: false },
    user: {
      deleteUser: { enabled: false },
      validateUserInfo: async ({ user, source }) => {
        // Enforce provider verification on existing sign-ins too.
        if (source.method === "oauth" && (source.oauth?.providerId !== "google" || user.emailVerified !== true)) {
          throw new APIError("FORBIDDEN", { code: "EMAIL_NOT_VERIFIED", message: "EMAIL_NOT_VERIFIED" });
        }
      },
    },
    account: { accountLinking: { enabled: false } },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-in/social": { window: 60, max: 10 },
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
    // Application MFA is excluded, including for previously enrolled admins.
    plugins: [],
    databaseHooks: {
      user: { create: { before: async (_value, ctx) => {
        if (ctx?.path === "/callback/:id") await requireAgreement();
      } } },
      account: { create: { before: async (value, ctx) => {
        if (ctx?.path !== "/callback/:id") return;
        const state = await requireAgreement();
        const tx = onboardingTransaction.getStore();
        if (!tx || value.providerId !== "google") throw new APIError("SERVICE_UNAVAILABLE", { code: "OAUTH_ONBOARDING_FAILED", message: "OAUTH_ONBOARDING_FAILED" });
        // Serialize the sole application writer for each provider subject. The
        // schema predates provider-key uniqueness; the second concurrent signup
        // must roll back even if Google returned a different email for that sub.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${'google:' + value.accountId}, 0))`);
        const [binding] = await tx.select({ id: authSchema.account.id }).from(authSchema.account).where(and(eq(authSchema.account.providerId, "google"), eq(authSchema.account.accountId, value.accountId))).limit(1);
        if (binding) throw new APIError("CONFLICT", { code: "ACCOUNT_NOT_LINKED", message: "ACCOUNT_NOT_LINKED" });
        try {
          const [visitor] = await tx.insert(appSchema.visitors).values({ userId: value.userId, locale: authLocale(state.serverContext?.locale) }).returning();
          await tx.insert(appSchema.consents).values({ visitorId: visitor.id, purpose: "health_history", policyVersion: STORAGE_POLICY_VERSION });
        } catch {
          // Throws inside the auth identity transaction: all inserts roll back.
          throw new APIError("SERVICE_UNAVAILABLE", { code: "OAUTH_ONBOARDING_FAILED", message: "OAUTH_ONBOARDING_FAILED" });
        }
      } } },
      session: { create: { before: async (value, ctx) => {
        const [user] = await db.select().from(authSchema.user).where(eq(authSchema.user.id, value.userId)).limit(1);
        const [admin] = await db.select().from(appSchema.adminAccounts).where(eq(appSchema.adminAccounts.userId, value.userId)).limit(1);
        if (!user?.emailVerified) throw new APIError("UNAUTHORIZED", { code: "UNAUTHENTICATED", message: "UNAUTHENTICATED" });
        if (ctx?.path === "/sign-in/email") {
          if (!admin?.enabled) throw new APIError("UNAUTHORIZED", { code: "INVALID_EMAIL_OR_PASSWORD", message: "INVALID_EMAIL_OR_PASSWORD" });
        } else if (ctx?.path === "/callback/:id") {
          await requireAgreement();
          const providers = await db.select({ id: authSchema.account.providerId }).from(authSchema.account).where(eq(authSchema.account.userId, value.userId));
          if (admin || !providers.some((p) => p.id === "google") || providers.some((p) => p.id !== "google")) {
            throw new APIError("FORBIDDEN", { code: "ACCOUNT_NOT_LINKED", message: "ACCOUNT_NOT_LINKED" });
          }
        } else throw new APIError("FORBIDDEN", { code: "AUTH_FLOW_DISABLED", message: "AUTH_FLOW_DISABLED" });
        const createdAt = value.createdAt ?? new Date();
        const limit = createdAt.getTime() + ADMIN_SESSION_SECONDS * 1000;
        return { data: { ...value, expiresAt: new Date(Math.min(value.expiresAt.getTime(), limit)), adminMfaVerifiedAt: null, adminLastSeenAt: admin ? createdAt : null } };
      } } },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (!isAllowedAuthEndpoint(ctx.path)) throw new APIError("NOT_FOUND", { code: "PUBLIC_AUTH_DISABLED", message: "PUBLIC_AUTH_DISABLED" });
        if (ctx.path === "/sign-in/social") {
          if (ctx.body?.provider !== "google" || !configuration.google) throw new APIError("SERVICE_UNAVAILABLE", { code: "GOOGLE_UNAVAILABLE", message: "GOOGLE_UNAVAILABLE" });
          if (ctx.body.idToken) throw new APIError("BAD_REQUEST", { code: "OAUTH_REDIRECT_REQUIRED", message: "OAUTH_REDIRECT_REQUIRED" });
          const data = ctx.body.additionalData;
          if (ctx.body.requestSignUp !== true || data?.storageConsent !== true || data?.policyVersion !== STORAGE_POLICY_VERSION) throw new APIError("BAD_REQUEST", { code: "STORAGE_CONSENT_REQUIRED", message: "STORAGE_CONSENT_REQUIRED" });
          if (!["en", "ur", "ar"].includes(data.locale)) throw new APIError("BAD_REQUEST", { code: "INVALID_LOCALE", message: "INVALID_LOCALE" });
          await addOAuthServerContext({ storageConsent: STORAGE_POLICY_VERSION, locale: data.locale });
        }
        if (ctx.path === "/sign-in/email") {
          const email = typeof ctx.body?.email === "string" ? ctx.body.email.trim().toLowerCase() : "";
          const [admin] = await db.select({ id: authSchema.user.id }).from(authSchema.user).innerJoin(appSchema.adminAccounts, eq(appSchema.adminAccounts.userId, authSchema.user.id)).where(and(eq(authSchema.user.email, email), eq(authSchema.user.emailVerified, true), eq(appSchema.adminAccounts.enabled, true))).limit(1);
          if (!admin) throw new APIError("UNAUTHORIZED", { code: "INVALID_EMAIL_OR_PASSWORD", message: "INVALID_EMAIL_OR_PASSWORD" });
        }
        if (ctx.path === "/get-session") {
          const current = await getAuthoritativeSessionFromCtx(ctx);
          if (!current) return;
          const [stored] = await db.select().from(authSchema.session).where(and(eq(authSchema.session.id, current.session.id), eq(authSchema.session.userId, current.user.id))).limit(1);
          const [admin] = await db.select().from(appSchema.adminAccounts).where(eq(appSchema.adminAccounts.userId, current.user.id)).limit(1);
          const now = Date.now();
          if (!stored || !current.user.emailVerified) throw new APIError("UNAUTHORIZED", { code: "UNAUTHENTICATED", message: "UNAUTHENTICATED" });
          if (admin) {
            if (!admin.enabled) throw new APIError("UNAUTHORIZED", { code: "UNAUTHENTICATED", message: "UNAUTHENTICATED" });
            if (now - stored.createdAt.getTime() >= ADMIN_SESSION_SECONDS * 1000 || !stored.adminLastSeenAt || now - stored.adminLastSeenAt.getTime() >= ADMIN_IDLE_SECONDS * 1000) {
              await db.delete(authSchema.session).where(eq(authSchema.session.id, stored.id));
              throw new APIError("UNAUTHORIZED", { code: "SESSION_EXPIRED", message: "SESSION_EXPIRED" });
            }
          } else {
            const providers = await db.select({ id: authSchema.account.providerId }).from(authSchema.account).where(eq(authSchema.account.userId, current.user.id));
            if (stored.createdAt < PUBLIC_AUTH_RESTORED_AT || !providers.some((p) => p.id === "google") || providers.some((p) => p.id !== "google")) throw new APIError("UNAUTHORIZED", { code: "UNAUTHENTICATED", message: "UNAUTHENTICATED" });
          }
        }
      }),
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type CurrentAccount = NonNullable<Awaited<ReturnType<Auth["api"]["getSession"]>>>;
