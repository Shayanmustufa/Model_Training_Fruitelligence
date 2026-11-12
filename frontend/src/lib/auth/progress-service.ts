import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { adminAccounts, consents, healthProfiles, scans, visitors } from "../db/schema";
import type { AuthDatabase } from "./config";
import { AccountError, ownedAccount } from "./account-service";
import { STORAGE_POLICY_VERSION } from "./policy";

export function progressPagination(params: URLSearchParams) {
  function integer(name: string, fallback: number, maximum: number) {
    const value = params.get(name);
    if (value === null) return fallback;
    if (!/^[1-9]\d*$/u.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > maximum) {
      throw new AccountError("INVALID_PAGINATION");
    }
    return Number(value);
  }
  return { page: integer("page", 1, 1_000_000), pageSize: integer("pageSize", 10, 50) };
}

export async function accountProgress(db: AuthDatabase, headers: Headers, pagination = { page: 1, pageSize: 10 }) {
  const current = await ownedAccount(headers);
  const { page, pageSize } = progressPagination(new URLSearchParams({ page: String(pagination.page), pageSize: String(pagination.pageSize) }));
  const empty = {
    profile: null, totals: { total: 0, accepted: 0, unrecognized: 0 },
    lastScanAt: null, lastActivityAt: null, history: [], page, pageSize, totalPages: 0,
  };
  return db.transaction(async (tx) => {
    const [admin] = await tx.select({ id: adminAccounts.userId }).from(adminAccounts).where(eq(adminAccounts.userId, current.user.id)).limit(1);
    if (admin) throw new AccountError("ADMIN_ACCOUNT_PROTECTED", 403);
    // Lock the immutable owner while reading so withdrawal/retention cannot
    // interleave a deleted profile with a surviving page of scan results.
    const [owner] = await tx.select({ id: visitors.id, lastSeenAt: visitors.lastSeenAt }).from(visitors).where(eq(visitors.userId, current.user.id)).for("update").limit(1);
    if (!owner) return empty;
    const [grant] = await tx.select({ id: consents.id }).from(consents).where(and(
      eq(consents.visitorId, owner.id), eq(consents.purpose, "health_history"),
      eq(consents.policyVersion, STORAGE_POLICY_VERSION), isNull(consents.withdrawnAt),
    )).limit(1);
    if (!grant) return empty;
    const [profile] = await tx.select({
      country: healthProfiles.country, diabetes: healthProfiles.diabetes,
      hypertension: healthProfiles.hypertension, anemia: healthProfiles.anemia,
      constipation: healthProfiles.constipation, weightManagement: healthProfiles.weightManagement,
      updatedAt: healthProfiles.updatedAt,
    }).from(healthProfiles).where(eq(healthProfiles.visitorId, owner.id)).limit(1);
    const [totals] = await tx.select({
      total: sql<number>`count(*)`.mapWith(Number),
      accepted: sql<number>`count(*) filter (where ${scans.outcome} = 'accepted')`.mapWith(Number),
      unrecognized: sql<number>`count(*) filter (where ${scans.outcome} = 'unrecognized')`.mapWith(Number),
      lastScanAt: sql<string | null>`max(${scans.createdAt})`,
    }).from(scans).where(eq(scans.visitorId, owner.id));
    const history = await tx.select({
      id: scans.id, createdAt: scans.createdAt, captureMode: scans.captureMode,
      fruitType: scans.fruitType, variety: scans.variety, confidence: scans.confidence, outcome: scans.outcome,
    }).from(scans).where(eq(scans.visitorId, owner.id)).orderBy(desc(scans.createdAt), desc(scans.id)).limit(pageSize).offset((page - 1) * pageSize);
    const lastScanAt = totals.lastScanAt ? new Date(totals.lastScanAt) : null;
    const lastActivityAt = new Date(Math.max(owner.lastSeenAt.getTime(), profile?.updatedAt.getTime() ?? 0, lastScanAt?.getTime() ?? 0));
    // Viewing retained progress counts as activity, but never recreates a visitor
    // or grants consent when retention or withdrawal has removed it.
    await tx.update(visitors).set({ lastSeenAt: new Date() }).where(eq(visitors.id, owner.id));
    return { profile: profile ?? null, totals: { total: totals.total, accepted: totals.accepted, unrecognized: totals.unrecognized },
      lastScanAt, lastActivityAt, history, page, pageSize, totalPages: Math.ceil(totals.total / pageSize) };
  });
}
