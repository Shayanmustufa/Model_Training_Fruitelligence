import "server-only";
import { and, eq, sql, type SQL } from "drizzle-orm";
import { getAdminAccess } from "@/lib/auth/access";
import { getDb } from "@/lib/db";
import { adminAccounts, adminAuditLogs, subscribers, visitors } from "@/lib/db/schema";

type Dataset = "visitors" | "health-profiles" | "subscribers" | "scans" | "audit";
type Row = Record<string, unknown>;

export class AdminDataError extends Error {
  constructor(public readonly code: string, public readonly status = 400) {
    super(code);
  }
}

function positiveInteger(value: string | null, fallback: number, maximum: number) {
  if (value === null) return fallback;
  if (!/^[1-9]\d{0,6}$/.test(value)) throw new AdminDataError("INVALID_FILTER");
  return Math.min(Number(value), maximum);
}

function dateBound(value: string | null, end: boolean) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new AdminDataError("INVALID_FILTER");
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new AdminDataError("INVALID_FILTER");
  if (end) date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

function searchTerm(value: string | null) {
  return value?.trim().slice(0, 120).replace(/[\\%_]/g, "\\$&") ?? "";
}

function validEnum<T extends string>(value: string | null, values: readonly T[]): T | null {
  if (!value) return null;
  if (!values.includes(value as T)) throw new AdminDataError("INVALID_FILTER");
  return value as T;
}

export type AdminFilters = ReturnType<typeof parseAdminFilters>;
export function parseAdminFilters(url: string) {
  const params = new URL(url).searchParams;
  const from = dateBound(params.get("from"), false);
  const to = dateBound(params.get("to"), true);
  if (from && to && from >= to) throw new AdminDataError("INVALID_FILTER");
  const condition = validEnum(params.get("condition"), ["diabetes", "hypertension", "anemia", "constipation", "weight_management"] as const);
  const answer = validEnum(params.get("answer"), ["yes", "no", "not_sure"] as const);
  const locale = validEnum(params.get("locale"), ["en", "ur", "ar"] as const);
  const outcome = validEnum(params.get("outcome"), ["accepted", "unrecognized"] as const);
  const status = validEnum(params.get("status"), ["subscribed", "unsubscribed"] as const);
  const order = validEnum(params.get("order"), ["asc", "desc"] as const) ?? "desc";
  return {
    page: positiveInteger(params.get("page"), 1, 100000),
    pageSize: positiveInteger(params.get("pageSize"), 20, 100),
    search: searchTerm(params.get("search")),
    from, to,
    country: params.get("country")?.trim().slice(0, 120) || null,
    locale, condition, answer, outcome, status, order,
    fruit: params.get("fruit")?.trim().slice(0, 120) || null,
    variety: params.get("variety")?.trim().slice(0, 120) || null,
    visitorId: params.get("visitorId") || null,
    sort: params.get("sort") || "",
  };
}

const conditionColumn: Record<NonNullable<AdminFilters["condition"]>, SQL> = {
  diabetes: sql.raw("hp.diabetes"), hypertension: sql.raw("hp.hypertension"),
  anemia: sql.raw("hp.anemia"), constipation: sql.raw("hp.constipation"),
  weight_management: sql.raw("hp.weight_management"),
};

const sortColumns: Record<Dataset, Record<string, string>> = {
  visitors: { firstSeenAt: "v.first_seen_at", lastSeenAt: "v.last_seen_at", country: "hp.country", locale: "v.locale", email: "u.email" },
  "health-profiles": { updatedAt: "hp.updated_at", country: "hp.country", lastSeenAt: "v.last_seen_at", email: "u.email" },
  subscribers: { subscribedAt: "sub.subscribed_at", email: "sub.email", status: "sub.status" },
  scans: { createdAt: "s.created_at", fruitType: "s.fruit_type", variety: "s.variety", confidence: "s.confidence", outcome: "s.outcome" },
  audit: { createdAt: "a.created_at", action: "a.action", outcome: "a.outcome" },
};
const defaultSort: Record<Dataset, string> = {
  visitors: "lastSeenAt", "health-profiles": "updatedAt", subscribers: "subscribedAt", scans: "createdAt", audit: "createdAt",
};

function conditionsFor(dataset: Dataset, f: AdminFilters) {
  const clauses: SQL[] = [];
  if (dataset === "subscribers") {
    if (f.search) clauses.push(sql`sub.email ILIKE ${`%${f.search}%`} ESCAPE '\\'`);
    if (f.status) clauses.push(sql`sub.status = ${f.status}`);
    if (f.from) clauses.push(sql`sub.subscribed_at >= ${f.from}`);
    if (f.to) clauses.push(sql`sub.subscribed_at < ${f.to}`);
  } else if (dataset === "audit") {
    if (f.search) clauses.push(sql`(a.action ILIKE ${`%${f.search}%`} ESCAPE '\\' OR a.target_type ILIKE ${`%${f.search}%`} ESCAPE '\\')`);
    if (f.from) clauses.push(sql`a.created_at >= ${f.from}`);
    if (f.to) clauses.push(sql`a.created_at < ${f.to}`);
  } else {
    if (f.country) clauses.push(sql`hp.country = ${f.country}`);
    if (f.locale) clauses.push(sql`v.locale = ${f.locale}`);
    if (f.condition && f.answer) clauses.push(sql`${conditionColumn[f.condition]} = ${f.answer}`);
    if (f.condition && !f.answer) clauses.push(sql`${conditionColumn[f.condition]} IS NOT NULL`);
    if (dataset === "scans") {
      if (f.visitorId) clauses.push(sql`s.visitor_id = ${assertId(f.visitorId)}::uuid`);
      if (f.search) clauses.push(sql`(u.email ILIKE ${`%${f.search}%`} ESCAPE '\\' OR s.fruit_type ILIKE ${`%${f.search}%`} ESCAPE '\\' OR s.variety ILIKE ${`%${f.search}%`} ESCAPE '\\')`);
      if (f.fruit) clauses.push(sql`s.fruit_type = ${f.fruit}`);
      if (f.variety) clauses.push(sql`s.variety = ${f.variety}`);
      if (f.outcome) clauses.push(sql`s.outcome = ${f.outcome}`);
      if (f.from) clauses.push(sql`s.created_at >= ${f.from}`);
      if (f.to) clauses.push(sql`s.created_at < ${f.to}`);
    } else {
      if (f.search) clauses.push(sql`(u.email ILIKE ${`%${f.search}%`} ESCAPE '\\' OR v.id::text ILIKE ${`%${f.search}%`} ESCAPE '\\' OR hp.country ILIKE ${`%${f.search}%`} ESCAPE '\\')`);
      if (f.from) clauses.push(sql`v.first_seen_at >= ${f.from}`);
      if (f.to) clauses.push(sql`v.first_seen_at < ${f.to}`);
      if (dataset === "health-profiles") clauses.push(sql`hp.visitor_id IS NOT NULL`);
    }
  }
  return clauses.length ? sql`WHERE ${sql.join(clauses, sql` AND `)}` : sql``;
}

function fromFor(dataset: Dataset) {
  if (dataset === "subscribers") return sql`FROM subscribers sub`;
  if (dataset === "audit") return sql`FROM admin_audit_logs a`;
  const join = sql`JOIN visitors v ON v.id = s.visitor_id`;
  const root = dataset === "scans" ? sql`FROM scans s ${join}` : sql`FROM visitors v`;
  return sql`${root} LEFT JOIN health_profiles hp ON hp.visitor_id = v.id LEFT JOIN "user" u ON u.id = v.user_id`;
}

function columnsFor(dataset: Dataset) {
  switch (dataset) {
    case "visitors": return sql`v.id, v.user_id AS "userId", u.email, v.locale, v.first_seen_at AS "firstSeenAt", v.last_seen_at AS "lastSeenAt", hp.country, (SELECT count(*)::int FROM scans s2 WHERE s2.visitor_id = v.id) AS "scanCount", EXISTS (SELECT 1 FROM consents c WHERE c.visitor_id = v.id AND c.purpose = 'health_history' AND c.withdrawn_at IS NULL) AS "hasConsent"`;
    case "health-profiles": return sql`v.id AS "visitorId", u.email, v.locale, hp.country, hp.diabetes, hp.hypertension, hp.anemia, hp.constipation, hp.weight_management AS "weightManagement", hp.questionnaire_version AS "questionnaireVersion", hp.updated_at AS "updatedAt"`;
    case "subscribers": return sql`sub.id, sub.email, sub.subscribed_at AS "subscribedAt", sub.status, sub.consent_version AS "consentVersion", sub.source`;
    case "scans": return sql`s.id, s.visitor_id AS "visitorId", u.email, v.locale, hp.country, s.request_id AS "requestId", s.capture_mode AS "captureMode", s.fruit_type AS "fruitType", s.variety, s.confidence, s.outcome, s.created_at AS "createdAt"`;
    case "audit": return sql`a.id, a.actor_user_id AS "actorUserId", a.action, a.target_type AS "targetType", a.target_id AS "targetId", a.outcome, a.created_at AS "createdAt"`;
  }
}

function orderFor(dataset: Dataset, f: AdminFilters) {
  const allowed = sortColumns[dataset];
  const key = Object.hasOwn(allowed, f.sort) ? f.sort : defaultSort[dataset];
  const column = sql.raw(allowed[key]);
  return sql`ORDER BY ${column} ${sql.raw(f.order.toUpperCase())}, ${sql.raw(dataset === "visitors" || dataset === "health-profiles" ? "v.id" : dataset === "subscribers" ? "sub.id" : dataset === "scans" ? "s.id" : "a.id")} ${sql.raw(f.order.toUpperCase())}`;
}

async function run(query: SQL): Promise<Row[]> {
  const result = await getDb().execute(query);
  return result.rows as Row[];
}

async function audit(actorUserId: string, action: string, targetType: string, targetId: string | null) {
  await getDb().insert(adminAuditLogs).values({ actorUserId, action, targetType, targetId, outcome: "success" });
}

export async function listAdminData(headers: Headers, dataset: Dataset, url: string) {
  const { session } = await getAdminAccess(headers);
  const f = parseAdminFilters(url);
  const where = conditionsFor(dataset, f), from = fromFor(dataset);
  const [count] = await run(sql`SELECT count(*)::int AS total ${from} ${where}`);
  const items = await run(sql`SELECT ${columnsFor(dataset)} ${from} ${where} ${orderFor(dataset, f)} LIMIT ${f.pageSize} OFFSET ${(f.page - 1) * f.pageSize}`);
  await audit(session.user.id, "dataset_read", dataset, null);
  return { items, total: Number(count?.total ?? 0), page: f.page, pageSize: f.pageSize };
}

export async function readOverview(headers: Headers, url: string) {
  await getAdminAccess(headers);
  const f = parseAdminFilters(url);
  const counts = await Promise.all((["visitors", "health-profiles", "scans", "subscribers"] as const).map(async (dataset) => {
    const [row] = await run(sql`SELECT count(*)::int AS total ${fromFor(dataset)} ${conditionsFor(dataset, f)}`);
    return Number(row?.total ?? 0);
  }));
  const from = fromFor("scans"), where = conditionsFor("scans", f);
  const fruitDistribution = await run(sql`SELECT s.fruit_type AS label, count(*)::int AS total ${from} ${where} GROUP BY s.fruit_type ORDER BY total DESC, label ASC`);
  const varietyDistribution = await run(sql`SELECT coalesce(s.variety, 'Unrecognized') AS label, count(*)::int AS total ${from} ${where} GROUP BY s.variety ORDER BY total DESC, label ASC`);
  return { trackedVisitors: counts[0], healthProfiles: counts[1], completedScans: counts[2], subscribers: counts[3], fruitDistribution, varietyDistribution };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function assertId(id: string) {
  if (!UUID.test(id)) throw new AdminDataError("INVALID_REQUEST");
  return id;
}

export async function readVisitorDetail(headers: Headers, id: string) {
  const { session } = await getAdminAccess(headers);
  assertId(id);
  const [visitor] = await run(sql`SELECT v.id, v.user_id AS "userId", u.email, v.locale, v.first_seen_at AS "firstSeenAt", v.last_seen_at AS "lastSeenAt", hp.country, hp.diabetes, hp.hypertension, hp.anemia, hp.constipation, hp.weight_management AS "weightManagement", hp.questionnaire_version AS "questionnaireVersion", hp.created_at AS "profileCreatedAt", hp.updated_at AS "profileUpdatedAt" FROM visitors v LEFT JOIN health_profiles hp ON hp.visitor_id = v.id LEFT JOIN "user" u ON u.id = v.user_id WHERE v.id = ${id}::uuid`);
  if (!visitor) throw new AdminDataError("NOT_FOUND", 404);
  const [consentRows, visitRows, scanRows, scanCount] = await Promise.all([
    run(sql`SELECT purpose, policy_version AS "policyVersion", granted_at AS "grantedAt", withdrawn_at AS "withdrawnAt" FROM consents WHERE visitor_id = ${id}::uuid ORDER BY granted_at DESC`),
    run(sql`SELECT id, started_at AS "startedAt", last_seen_at AS "lastSeenAt", locale, environment FROM visitor_sessions WHERE visitor_id = ${id}::uuid ORDER BY started_at DESC LIMIT 100`),
    run(sql`SELECT id, request_id AS "requestId", capture_mode AS "captureMode", fruit_type AS "fruitType", variety, confidence, outcome, created_at AS "createdAt" FROM scans WHERE visitor_id = ${id}::uuid ORDER BY created_at DESC LIMIT 200`),
    run(sql`SELECT count(*)::int AS total FROM scans WHERE visitor_id = ${id}::uuid`),
  ]);
  await audit(session.user.id, "visitor_detail_read", "visitor", id);
  return { visitor, consents: consentRows, visits: visitRows, scans: scanRows, scanTotal: Number(scanCount[0]?.total ?? 0) };
}

export async function deleteAdminRecord(headers: Headers, dataset: "visitors" | "subscribers", id: string) {
  const { session } = await getAdminAccess(headers);
  assertId(id);
  await getDb().transaction(async (tx) => {
    const [membership] = await tx.select({ userId: adminAccounts.userId }).from(adminAccounts).where(and(eq(adminAccounts.userId, session.user.id), eq(adminAccounts.enabled, true))).limit(1);
    if (!membership) throw new AdminDataError("ADMIN_FORBIDDEN", 403);
    const deleted = dataset === "visitors"
      ? await tx.delete(visitors).where(eq(visitors.id, id)).returning({ id: visitors.id })
      : await tx.delete(subscribers).where(eq(subscribers.id, id)).returning({ id: subscribers.id });
    if (deleted.length === 0) throw new AdminDataError("NOT_FOUND", 404);
    await tx.insert(adminAuditLogs).values({ actorUserId: session.user.id, action: dataset === "visitors" ? "visitor_deleted" : "subscriber_deleted", targetType: dataset === "visitors" ? "visitor" : "subscriber", targetId: id, outcome: "success" });
  });
  return { deleted: true };
}

const exportColumns: Record<Dataset, [string, string][]> = {
  visitors: [["id", "Visitor ID"], ["email", "Account email"], ["locale", "Language"], ["country", "Country"], ["firstSeenAt", "First seen"], ["lastSeenAt", "Last seen"], ["scanCount", "Scans"], ["hasConsent", "Current consent"]],
  "health-profiles": [["visitorId", "Visitor ID"], ["email", "Account email"], ["locale", "Language"], ["country", "Country"], ["diabetes", "Diabetes"], ["hypertension", "Hypertension"], ["anemia", "Anemia"], ["constipation", "Constipation"], ["weightManagement", "Weight management"], ["questionnaireVersion", "Questionnaire version"], ["updatedAt", "Updated"]],
  subscribers: [["id", "Subscriber ID"], ["email", "Email"], ["subscribedAt", "Subscribed at"], ["status", "Status"], ["consentVersion", "Consent version"], ["source", "Source"]],
  scans: [["id", "Scan ID"], ["visitorId", "Visitor ID"], ["email", "Account email"], ["locale", "Language"], ["country", "Country"], ["requestId", "Request ID"], ["captureMode", "Capture mode"], ["fruitType", "Fruit"], ["variety", "Variety"], ["confidence", "Confidence"], ["outcome", "Outcome"], ["createdAt", "Created"]],
  audit: [["id", "Audit ID"], ["actorUserId", "Actor user ID"], ["action", "Action"], ["targetType", "Target type"], ["targetId", "Target ID"], ["outcome", "Outcome"], ["createdAt", "Created"]],
};

export function safeCsvCell(value: unknown) {
  let text = value instanceof Date ? value.toISOString() : value == null ? "" : String(value);
  text = text.replace(/\0/g, "");
  if (/^[\s\u200b-\u200d\u2060\ufeff]*[=+\-@]/iu.test(text) || /^[\t\r\n]/u.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export async function exportAdminData(headers: Headers, dataset: Dataset, url: string) {
  const { session } = await getAdminAccess(headers);
  const f = parseAdminFilters(url);
  const from = fromFor(dataset), where = conditionsFor(dataset, f);
  const [count] = await run(sql`SELECT count(*)::int AS total ${from} ${where}`);
  const total = Number(count?.total ?? 0);
  if (total > 50000) throw new AdminDataError("EXPORT_TOO_LARGE", 413);
  const rows: Row[] = [];
  for (let offset = 0; offset < total; offset += 1000) {
    rows.push(...await run(sql`SELECT ${columnsFor(dataset)} ${from} ${where} ${orderFor(dataset, f)} LIMIT 1000 OFFSET ${offset}`));
  }
  const columns = exportColumns[dataset];
  const csv = "\uFEFF" + [columns.map(([, label]) => safeCsvCell(label)).join(","), ...rows.map((row) => columns.map(([key]) => safeCsvCell(row[key])).join(","))].join("\r\n") + "\r\n";
  await audit(session.user.id, "dataset_exported", dataset, null);
  return csv;
}

export const exportDatasets = ["visitors", "health-profiles", "subscribers", "scans", "audit"] as const;
export const listDatasets = ["visitors", "health-profiles", "subscribers", "scans", "audit"] as const;
