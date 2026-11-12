import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { username } from "better-auth/plugins";
import { APIError, createAuthMiddleware, getAuthoritativeSessionFromCtx } from "better-auth/api";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { and, eq } from "drizzle-orm";
import type { getDb } from "../db";
import * as authSchema from "../db/auth-schema";
import * as appSchema from "../db/schema";
import { ADMIN_IDLE_SECONDS, ADMIN_SESSION_SECONDS, MIN_PASSWORD_LENGTH, PUBLIC_AUTH_RESTORED_AT, STORAGE_POLICY_VERSION, validUsername, type AuthLocale } from "./policy";
import { authOrigins } from "./origins";
import { isAllowedAuthEndpoint } from "./endpoints";

export type AuthDatabase = ReturnType<typeof getDb>;
export interface AuthConfiguration {
  db: AuthDatabase; baseURL: string; secret: string; production?: boolean;
  /** Ignored compatibility input: application MFA is excluded. */
  adminMfaRequired?: boolean;
}
export type RegistrationInput = { username: string; password: string; storageConsent: true; policyVersion: string; locale: AuthLocale };

export function createAuth(configuration: AuthConfiguration) {
  const { db, baseURL, secret } = configuration;
  if (secret.length < 32) throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters.");
  const origin = new URL(baseURL).origin;
  if (configuration.production && !origin.startsWith("https://")) throw new Error("Production authentication requires HTTPS.");
  type Transaction = Parameters<Parameters<AuthDatabase["transaction"]>[0]>[0];
  const transaction = new AsyncLocalStorage<Transaction>();
  // This capability exists only on the server; request JSON cannot set it.
  const registration = new AsyncLocalStorage<RegistrationInput>();
  const transactionalDb = new Proxy(db, {
    get(target, property) {
      if (property === "transaction") return (callback: (tx: Transaction) => Promise<unknown>) =>
        target.transaction((tx) => transaction.run(tx, () => callback(tx)));
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const unauthorized = () => new APIError("UNAUTHORIZED", { code: "INVALID_USERNAME_OR_PASSWORD", message: "INVALID_USERNAME_OR_PASSWORD" });
  const auth = betterAuth({
    appName: "Agrovisoon FYP", baseURL: origin, basePath: "/api/auth", secret,
    trustedOrigins: authOrigins(origin, process.env.BETTER_AUTH_ADDITIONAL_ORIGINS),
    logger: { disabled: true },
    database: drizzleAdapter(transactionalDb, { provider: "pg", schema: authSchema, transaction: true }),
    advanced: { useSecureCookies: configuration.production ?? false,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: configuration.production ?? false },
      database: { generateId: "uuid" } },
    emailAndPassword: { enabled: true, requireEmailVerification: false, autoSignIn: false,
      minPasswordLength: MIN_PASSWORD_LENGTH, maxPasswordLength: 128 },
    emailVerification: { sendOnSignUp: false, sendOnSignIn: false },
    user: { deleteUser: { enabled: false }, changeEmail: { enabled: false } },
    account: { accountLinking: { enabled: false } },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 60,
      customRules: { "/sign-in/email": { window: 60, max: 5 }, "/sign-in/username": { window: 60, max: 5 } } },
    session: { expiresIn: ADMIN_SESSION_SECONDS, disableSessionRefresh: true,
      cookieCache: { enabled: false }, additionalFields: {
        adminMfaVerifiedAt: { type: "date", required: false, input: false },
        adminLastSeenAt: { type: "date", required: false, input: false },
      } },
    plugins: [username({ minUsernameLength: 3, maxUsernameLength: 30, immutableUsername: true,
      usernameNormalization: (value) => value.toLowerCase(), validationOrder: { username: "post-normalization" }, usernameValidator: validUsername })],
    databaseHooks: {
      user: { create: { before: async (_value, ctx) => {
        if (ctx?.path === "/sign-up/email" && !registration.getStore()) throw new APIError("FORBIDDEN", { code: "PUBLIC_AUTH_DISABLED", message: "PUBLIC_AUTH_DISABLED" });
      } } },
      account: { create: { before: async (value, ctx) => {
        if (ctx?.path !== "/sign-up/email") return;
        const agreement = registration.getStore();
        const tx = transaction.getStore();
        if (!agreement || !tx || value.providerId !== "credential") throw new APIError("SERVICE_UNAVAILABLE", { code: "REGISTRATION_FAILED", message: "REGISTRATION_FAILED" });
        // Better Auth 1.7.18 wraps signup in runWithTransaction. Its after hooks
        // run after commit; consent therefore belongs in this before hook.
        const [visitor] = await tx.insert(appSchema.visitors).values({ userId: value.userId, locale: agreement.locale }).returning();
        await tx.insert(appSchema.consents).values({ visitorId: visitor.id, purpose: "health_history", policyVersion: STORAGE_POLICY_VERSION });
      } } },
      session: { create: { before: async (value, ctx) => {
        // Password changes rotate sessions inside the library transaction. Use
        // that connection for eligibility reads to avoid a second connection
        // observing stale data or waiting on the transaction it must complete.
        const reader = transaction.getStore() ?? db;
        const [user] = await reader.select().from(authSchema.user).where(eq(authSchema.user.id, value.userId)).limit(1);
        const [admin] = await reader.select().from(appSchema.adminAccounts).where(eq(appSchema.adminAccounts.userId, value.userId)).limit(1);
        if (ctx?.path === "/sign-in/email") {
          if (!user?.emailVerified || !admin?.enabled) throw unauthorized();
        } else if (ctx?.path === "/sign-in/username" || (ctx?.path === "/change-password" && !ctx.request && !admin)) {
          if (!user?.username || !validUsername(user.username) || admin) throw unauthorized();
        } else if (ctx?.path === "/change-password" && !ctx.request && admin?.enabled && user?.emailVerified) {
          // The authenticated server account-control service confirmed the
          // current password; Better Auth rotates the current session here.
        } else throw new APIError("FORBIDDEN", { code: "AUTH_FLOW_DISABLED", message: "AUTH_FLOW_DISABLED" });
        const createdAt = value.createdAt ?? new Date();
        return { data: { ...value, expiresAt: new Date(Math.min(value.expiresAt.getTime(), createdAt.getTime() + ADMIN_SESSION_SECONDS * 1000)), adminMfaVerifiedAt: null, adminLastSeenAt: admin ? createdAt : null } };
      } } },
    },
    hooks: { before: createAuthMiddleware(async (ctx) => {
      if (!(ctx.path === "/sign-up/email" && registration.getStore()) && !(ctx.path === "/change-password" && !ctx.request) && !isAllowedAuthEndpoint(ctx.path)) throw new APIError("NOT_FOUND", { code: "PUBLIC_AUTH_DISABLED", message: "PUBLIC_AUTH_DISABLED" });
      if (ctx.path === "/sign-in/email") {
        const email = typeof ctx.body?.email === "string" ? ctx.body.email.trim().toLowerCase() : "";
        const [admin] = await db.select({ id: authSchema.user.id }).from(authSchema.user).innerJoin(appSchema.adminAccounts, eq(appSchema.adminAccounts.userId, authSchema.user.id)).where(and(eq(authSchema.user.email, email), eq(authSchema.user.emailVerified, true), eq(appSchema.adminAccounts.enabled, true))).limit(1);
        if (!admin) throw new APIError("UNAUTHORIZED", { code: "INVALID_EMAIL_OR_PASSWORD", message: "INVALID_EMAIL_OR_PASSWORD" });
      }
      if (ctx.path === "/sign-in/username" && (typeof ctx.body?.username !== "string" || !validUsername(ctx.body.username.toLowerCase()))) throw unauthorized();
      if (ctx.path === "/get-session") {
        const current = await getAuthoritativeSessionFromCtx(ctx);
        if (!current) return;
        const [stored] = await db.select().from(authSchema.session).where(and(eq(authSchema.session.id, current.session.id), eq(authSchema.session.userId, current.user.id))).limit(1);
        const [admin] = await db.select().from(appSchema.adminAccounts).where(eq(appSchema.adminAccounts.userId, current.user.id)).limit(1);
        const now = Date.now();
        if (!stored || stored.expiresAt.getTime() <= now) throw unauthorized();
        if (now - stored.createdAt.getTime() >= ADMIN_SESSION_SECONDS * 1000) {
          await db.delete(authSchema.session).where(eq(authSchema.session.id, stored.id));
          throw new APIError("UNAUTHORIZED", { code: "SESSION_EXPIRED", message: "SESSION_EXPIRED" });
        }
        if (admin) {
          if (!admin.enabled || !current.user.emailVerified) throw unauthorized();
          if (now - stored.createdAt.getTime() >= ADMIN_SESSION_SECONDS * 1000 || !stored.adminLastSeenAt || now - stored.adminLastSeenAt.getTime() >= ADMIN_IDLE_SECONDS * 1000) {
            await db.delete(authSchema.session).where(eq(authSchema.session.id, stored.id));
            throw new APIError("UNAUTHORIZED", { code: "SESSION_EXPIRED", message: "SESSION_EXPIRED" });
          }
        } else {
          const providers = await db.select({ id: authSchema.account.providerId }).from(authSchema.account).where(eq(authSchema.account.userId, current.user.id));
          if (stored.createdAt < PUBLIC_AUTH_RESTORED_AT || !current.user.username || !providers.some((p) => p.id === "credential") || providers.some((p) => p.id !== "credential")) throw unauthorized();
        }
      }
    }) },
  });
  async function register(input: RegistrationInput) {
    if (!validUsername(input.username) || input.storageConsent !== true || input.policyVersion !== STORAGE_POLICY_VERSION || !["en", "ur", "ar"].includes(input.locale)) throw new APIError("BAD_REQUEST", { code: "INVALID_REGISTRATION", message: "INVALID_REGISTRATION" });
    // Never accept email/name/roles from public callers. Public signup does not
    // create a session: the user signs in using the normal throttled endpoint.
    return registration.run(input, () => auth.api.signUpEmail({ body: {
      username: input.username, displayUsername: input.username, name: input.username,
      email: `${randomUUID()}@accounts.invalid`, password: input.password,
    } }));
  }
  return Object.assign(auth, { register });
}

export type Auth = ReturnType<typeof createAuth>;
export type CurrentAccount = NonNullable<Awaited<ReturnType<Auth["api"]["getSession"]>>>;
