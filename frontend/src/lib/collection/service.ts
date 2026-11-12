import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getCurrentAccount } from "@/lib/auth/access";
import { STORAGE_POLICY_VERSION, authLocale } from "@/lib/auth/policy";
import { getDb } from "@/lib/db";
import { adminAccounts, consents, healthProfiles, scans, visitorSessions, visitors } from "@/lib/db/schema";
import { CollectionError, guestTokenHash, predictionForStorage, profileResponse, QUESTIONNAIRE_VERSION, retentionCutoff, validGuestToken, type ProfileInput } from "./validation";

const GUEST_COOKIE = "fyp_guest";
const VISIT_COOKIE = "fyp_visit";
const COOKIE_SECONDS = 180 * 24 * 60 * 60;
type DB = ReturnType<typeof getDb>;

function cookie(headers: Headers, name: string) {
  const raw = headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return raw?.slice(name.length + 1) ?? null;
}

export function privateCookie(name: string, value: string, origin: string, age = COOKIE_SECONDS) {
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${new URL(origin).protocol === "https:" ? "; Secure" : ""}`;
}

function environment(): "development" | "preview" | "production" {
  return process.env.VERCEL_ENV === "production" ? "production" : process.env.VERCEL_ENV === "preview" ? "preview" : "development";
}

// Cookie presence is only an optimization; the session guard remains authoritative.
function hasAuthCookie(request: Request) {
  return request.headers.get("cookie")?.split(";").some((part) => /^(?:__Secure-)?better-auth\.session_token=/u.test(part.trim())) ?? false;
}

async function publicAccount(db: DB, request: Request) {
  if (!hasAuthCookie(request)) return null;
  const current = await getCurrentAccount(request.headers);
  if (!current) return null;
  // Administrator cookies never authorize public health collection, even when
  // an old account visitor record still exists.
  const [admin] = await db.select({ id: adminAccounts.userId }).from(adminAccounts).where(eq(adminAccounts.userId, current.user.id)).limit(1);
  return admin ? null : current;
}

async function consentedVisitor(db: DB, request: Request, account: Awaited<ReturnType<typeof publicAccount>>): Promise<{ id: string; account: boolean } | null> {
  if (account) {
    if (!account.user.emailVerified) throw new CollectionError("EMAIL_NOT_VERIFIED", 403);
    const [found] = await db.select({ id: visitors.id }).from(visitors).innerJoin(consents, eq(consents.visitorId, visitors.id)).where(and(
      eq(visitors.userId, account.user.id), eq(consents.purpose, "health_history"),
      eq(consents.policyVersion, STORAGE_POLICY_VERSION), isNull(consents.withdrawnAt),
    )).limit(1);
    // An account without consent must never fall back to an unrelated guest cookie.
    if (!found) throw new CollectionError("CONSENT_REQUIRED", 403);
    return { id: found.id, account: true };
  }
  const token = cookie(request.headers, GUEST_COOKIE);
  if (!validGuestToken(token)) return null;
  const [found] = await db.select({ id: visitors.id }).from(visitors).innerJoin(consents, eq(consents.visitorId, visitors.id)).where(and(
    eq(visitors.guestTokenHash, guestTokenHash(token)), eq(consents.purpose, "health_history"),
    eq(consents.policyVersion, STORAGE_POLICY_VERSION), isNull(consents.withdrawnAt),
  )).limit(1);
  return found ? { id: found.id, account: false } : null;
}

export async function getProfile(request: Request) {
  if (!hasAuthCookie(request) && !validGuestToken(cookie(request.headers, GUEST_COOKIE))) return profileResponse(null, false, false);
  const db = getDb();
  const identity = await consentedVisitor(db, request, await publicAccount(db, request));
  if (!identity) return profileResponse(null, false, false);
  const [stored] = await db.select().from(healthProfiles).where(eq(healthProfiles.visitorId, identity.id)).limit(1);
  // A read is use of this consented visitor record and resets the inactivity clock.
  await db.update(visitors).set({ lastSeenAt: new Date() }).where(eq(visitors.id, identity.id));
  if (!stored) return profileResponse(null, true, identity.account);
  return profileResponse({ country: stored.country, diabetes: stored.diabetes, hypertension: stored.hypertension,
    anemia: stored.anemia, constipation: stored.constipation, weightManagement: stored.weightManagement }, true, identity.account);
}

export async function saveProfile(request: Request, input: ProfileInput, wantsStorage: boolean) {
  // Session-only use never opens the auth or collection database, for any identity.
  if (!wantsStorage) return { data: profileResponse(input, false, false), setCookie: null };
  const db = getDb();
  const account = await publicAccount(db, request);
  let guestToken: string | null = null;
  let visitorId: string | null = null;
  {
    const existing = await consentedVisitor(db, request, account);
    if (existing) visitorId = existing.id;
    else {
      // New guest storage always needs a fresh explicit grant; no login merge.
      guestToken = randomBytes(32).toString("hex");
      // Visitor, consent, and first profile are committed together below.
    }
  }
  await db.transaction(async (tx) => {
    if (guestToken) {
      const locale = authLocale(cookie(request.headers, "locale"));
      const [created] = await tx.insert(visitors).values({ guestTokenHash: guestTokenHash(guestToken), locale }).returning({ id: visitors.id });
      visitorId = created.id;
      await tx.insert(consents).values({ visitorId, purpose: "health_history", policyVersion: STORAGE_POLICY_VERSION });
    } else {
      const [owner] = await tx.select({ id: visitors.id }).from(visitors).where(eq(visitors.id, visitorId!)).for("update").limit(1);
      if (!owner) throw new CollectionError("CONSENT_REQUIRED", 403);
      const [grant] = await tx.select({ id: consents.id }).from(consents).where(and(
        eq(consents.visitorId, owner.id), eq(consents.purpose, "health_history"),
        eq(consents.policyVersion, STORAGE_POLICY_VERSION), isNull(consents.withdrawnAt),
      )).limit(1);
      if (!grant) throw new CollectionError("CONSENT_REQUIRED", 403);
    }
    const id = visitorId;
    if (!id) throw new CollectionError("CONSENT_REQUIRED", 403);
    await tx.insert(healthProfiles).values({ visitorId: id, ...input, questionnaireVersion: QUESTIONNAIRE_VERSION }).onConflictDoUpdate({
      target: healthProfiles.visitorId,
      set: { ...input, questionnaireVersion: QUESTIONNAIRE_VERSION, updatedAt: new Date() },
    });
    await tx.update(visitors).set({ lastSeenAt: new Date() }).where(eq(visitors.id, id));
  });
  return { data: profileResponse(input, true, !!account), setCookie: guestToken ? privateCookie(GUEST_COOKIE, guestToken, process.env.BETTER_AUTH_URL || "http://localhost:3000") : null };
}

export async function withdrawGuestStorage(request: Request) {
  const token = cookie(request.headers, GUEST_COOKIE);
  if (validGuestToken(token)) await getDb().delete(visitors).where(eq(visitors.guestTokenHash, guestTokenHash(token)));
  return privateCookie(GUEST_COOKIE, "", process.env.BETTER_AUTH_URL || "http://localhost:3000", 0);
}

export async function recordScan(request: Request, requestId: string, captureMode: "upload" | "camera", prediction: unknown) {
  const row = predictionForStorage(prediction);
  if (!row) return { saved: false as const, setCookie: null };
  if (!hasAuthCookie(request) && !validGuestToken(cookie(request.headers, GUEST_COOKIE))) return { saved: false as const, setCookie: null };
  const db = getDb();
  const identity = await consentedVisitor(db, request, await publicAccount(db, request));
  if (!identity) return { saved: false as const, setCookie: null };
  const preferredVisit = cookie(request.headers, VISIT_COOKIE);
  const visitId = preferredVisit && /^[0-9a-f-]{36}$/iu.test(preferredVisit) ? preferredVisit : randomUUID();
  const locale = authLocale(cookie(request.headers, "locale"));
  const outcome = await db.transaction(async (tx) => {
    // Lock the visitor to serialize retention/withdrawal with a new scan.
    const [owner] = await tx.select({ id: visitors.id }).from(visitors).where(eq(visitors.id, identity.id)).for("update").limit(1);
    if (!owner) throw new CollectionError("CONSENT_REQUIRED", 403);
    const [grant] = await tx.select({ id: consents.id }).from(consents).where(and(
      eq(consents.visitorId, identity.id), eq(consents.purpose, "health_history"),
      eq(consents.policyVersion, STORAGE_POLICY_VERSION), isNull(consents.withdrawnAt),
    )).limit(1);
    if (!grant) throw new CollectionError("CONSENT_REQUIRED", 403);
    const [prior] = await tx.select({ visitorId: scans.visitorId }).from(scans).where(eq(scans.requestId, requestId)).limit(1);
    if (prior) {
      if (prior.visitorId !== identity.id) throw new CollectionError("SCAN_ID_CONFLICT", 409);
      return { saved: true, visitId: null };
    }
    const [existingVisit] = await tx.select({ id: visitorSessions.id }).from(visitorSessions).where(and(eq(visitorSessions.id, visitId), eq(visitorSessions.visitorId, identity.id))).limit(1);
    const effectiveVisit = existingVisit?.id ?? randomUUID();
    if (existingVisit) await tx.update(visitorSessions).set({ lastSeenAt: new Date() }).where(eq(visitorSessions.id, effectiveVisit));
    else await tx.insert(visitorSessions).values({ id: effectiveVisit, visitorId: identity.id, locale, environment: environment() });
    const [inserted] = await tx.insert(scans).values({ visitorId: identity.id, visitorSessionId: effectiveVisit, requestId, captureMode, ...row }).onConflictDoNothing({ target: scans.requestId }).returning({ id: scans.id });
    if (!inserted) {
      const [concurrent] = await tx.select({ visitorId: scans.visitorId }).from(scans).where(eq(scans.requestId, requestId)).limit(1);
      if (!concurrent || concurrent.visitorId !== identity.id) throw new CollectionError("SCAN_ID_CONFLICT", 409);
    }
    await tx.update(visitors).set({ lastSeenAt: new Date() }).where(eq(visitors.id, identity.id));
    return { saved: true, visitId: effectiveVisit };
  });
  return { saved: outcome.saved, setCookie: outcome.visitId ? privateCookie(VISIT_COOKIE, outcome.visitId, process.env.BETTER_AUTH_URL || "http://localhost:3000") : null };
}

export async function purgeInactiveVisitors(now = new Date(), limit = 500) {
  const db = getDb();
  const cutoff = retentionCutoff(now);
  const deleted = await db.execute(sql`with expired as (
    select id from visitors where last_seen_at < ${cutoff} order by last_seen_at, id limit ${limit} for update skip locked
  ) delete from visitors where id in (select id from expired) returning id`);
  return deleted.rows.length;
}
