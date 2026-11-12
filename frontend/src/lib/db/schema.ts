import { sql } from "drizzle-orm";
import {
  boolean, check, doublePrecision, foreignKey, index, pgEnum, pgTable,
  text, timestamp, unique, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

const time = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
export const healthAnswer = pgEnum("health_answer", ["yes", "no", "not_sure"]);
export const consentPurpose = pgEnum("consent_purpose", ["health_history", "marketing"]);
export const captureMode = pgEnum("capture_mode", ["upload", "camera"]);
export const scanOutcome = pgEnum("scan_outcome", ["accepted", "unrecognized"]);
export const subscriberStatus = pgEnum("subscriber_status", ["subscribed", "unsubscribed"]);

export const adminAccounts = pgTable("admin_accounts", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  enabled: boolean("enabled").notNull().default(true),
  patternHash: text("pattern_hash"),
  createdAt: time("created_at").notNull().defaultNow(),
});

export const visitors = pgTable("visitors", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").unique().references(() => user.id, { onDelete: "cascade" }),
  guestTokenHash: text("guest_token_hash").unique(),
  firstSeenAt: time("first_seen_at").notNull().defaultNow(),
  lastSeenAt: time("last_seen_at").notNull().defaultNow(),
  locale: text("locale").notNull().default("en"),
}, (t) => [
  check("visitors_identity_xor", sql`(${t.userId} IS NOT NULL) <> (${t.guestTokenHash} IS NOT NULL)`),
  check("visitors_guest_hash_format", sql`${t.guestTokenHash} IS NULL OR ${t.guestTokenHash} ~ '^[a-f0-9]{64}$'`),
  check("visitors_seen_order", sql`${t.lastSeenAt} >= ${t.firstSeenAt}`),
  check("visitors_locale", sql`${t.locale} IN ('en', 'ur', 'ar')`),
  index("visitors_last_seen_idx").on(t.lastSeenAt, t.id),
  index("visitors_locale_idx").on(t.locale),
]);

export const visitorSessions = pgTable("visitor_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  visitorId: uuid("visitor_id").notNull().references(() => visitors.id, { onDelete: "cascade" }),
  startedAt: time("started_at").notNull().defaultNow(),
  lastSeenAt: time("last_seen_at").notNull().defaultNow(),
  locale: text("locale").notNull().default("en"),
  environment: text("environment").notNull(),
}, (t) => [
  unique("visitor_sessions_id_visitor_unique").on(t.id, t.visitorId),
  check("visitor_sessions_seen_order", sql`${t.lastSeenAt} >= ${t.startedAt}`),
  check("visitor_sessions_environment", sql`${t.environment} IN ('development', 'preview', 'production')`),
  check("visitor_sessions_locale", sql`${t.locale} IN ('en', 'ur', 'ar')`),
  index("visitor_sessions_visitor_started_idx").on(t.visitorId, t.startedAt),
]);

export const healthProfiles = pgTable("health_profiles", {
  visitorId: uuid("visitor_id").primaryKey().references(() => visitors.id, { onDelete: "cascade" }),
  country: text("country"),
  diabetes: healthAnswer("diabetes"),
  hypertension: healthAnswer("hypertension"),
  anemia: healthAnswer("anemia"),
  constipation: healthAnswer("constipation"),
  weightManagement: healthAnswer("weight_management"),
  questionnaireVersion: text("questionnaire_version").notNull(),
  createdAt: time("created_at").notNull().defaultNow(),
  updatedAt: time("updated_at").notNull().defaultNow(),
}, (t) => [
  check("health_profiles_questionnaire_version", sql`length(btrim(${t.questionnaireVersion})) > 0`),
  index("health_profiles_country_idx").on(t.country),
  index("health_profiles_updated_idx").on(t.updatedAt),
  index("health_profiles_diabetes_idx").on(t.diabetes),
  index("health_profiles_hypertension_idx").on(t.hypertension),
  index("health_profiles_anemia_idx").on(t.anemia),
  index("health_profiles_constipation_idx").on(t.constipation),
  index("health_profiles_weight_management_idx").on(t.weightManagement),
]);

export const consents = pgTable("consents", {
  id: uuid("id").primaryKey().defaultRandom(),
  visitorId: uuid("visitor_id").notNull().references(() => visitors.id, { onDelete: "cascade" }),
  purpose: consentPurpose("purpose").notNull(),
  policyVersion: text("policy_version").notNull(),
  grantedAt: time("granted_at").notNull().defaultNow(),
  withdrawnAt: time("withdrawn_at"),
}, (t) => [
  check("consents_policy_version", sql`length(btrim(${t.policyVersion})) > 0`),
  check("consents_withdrawal_order", sql`${t.withdrawnAt} IS NULL OR ${t.withdrawnAt} >= ${t.grantedAt}`),
  uniqueIndex("consents_current_visitor_purpose_unique").on(t.visitorId, t.purpose).where(sql`${t.withdrawnAt} IS NULL`),
  index("consents_visitor_granted_idx").on(t.visitorId, t.grantedAt),
]);

export const scans = pgTable("scans", {
  id: uuid("id").primaryKey().defaultRandom(),
  visitorId: uuid("visitor_id").notNull().references(() => visitors.id, { onDelete: "cascade" }),
  visitorSessionId: uuid("visitor_session_id").notNull(),
  requestId: uuid("request_id").notNull().unique(),
  captureMode: captureMode("capture_mode").notNull(),
  fruitType: text("fruit_type").notNull(),
  variety: text("variety"),
  confidence: doublePrecision("confidence"),
  outcome: scanOutcome("outcome").notNull(),
  createdAt: time("created_at").notNull().defaultNow(),
}, (t) => [
  foreignKey({ name: "scans_session_visitor_fk", columns: [t.visitorSessionId, t.visitorId], foreignColumns: [visitorSessions.id, visitorSessions.visitorId] }).onDelete("cascade"),
  check("scans_confidence_range", sql`${t.confidence} IS NULL OR (${t.confidence} >= 0 AND ${t.confidence} <= 100)`),
  check("scans_fruit_type", sql`length(btrim(${t.fruitType})) > 0`),
  index("scans_created_idx").on(t.createdAt, t.id),
  index("scans_visitor_created_idx").on(t.visitorId, t.createdAt, t.id),
  index("scans_session_visitor_idx").on(t.visitorSessionId, t.visitorId),
  index("scans_fruit_created_idx").on(t.fruitType, t.createdAt),
  index("scans_variety_created_idx").on(t.variety, t.createdAt),
  index("scans_outcome_created_idx").on(t.outcome, t.createdAt),
]);

export const subscribers = pgTable("subscribers", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  subscribedAt: time("subscribed_at").notNull().defaultNow(),
  status: subscriberStatus("status").notNull().default("subscribed"),
  consentVersion: text("consent_version").notNull(),
  source: text("source").notNull(),
}, (t) => [
  check("subscribers_normalized_email", sql`${t.email} = lower(btrim(${t.email})) AND ${t.email} ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'`),
  check("subscribers_consent_version", sql`length(btrim(${t.consentVersion})) > 0`),
  check("subscribers_source", sql`length(btrim(${t.source})) > 0`),
  index("subscribers_subscribed_idx").on(t.subscribedAt, t.id),
  index("subscribers_status_idx").on(t.status),
]);

export const appSettings = pgTable("app_settings", {
  singleton: boolean("singleton").primaryKey().default(true),
  requireVisitorLogin: boolean("require_visitor_login").notNull().default(false),
  updatedAt: time("updated_at").notNull().defaultNow(),
  updatedBy: text("updated_by").references(() => adminAccounts.userId, { onDelete: "set null" }),
}, (t) => [check("app_settings_singleton_true", sql`${t.singleton} = true`)]);

export const adminAuditLogs = pgTable("admin_audit_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  targetType: text("target_type").notNull(),
  targetId: text("target_id"),
  outcome: text("outcome").notNull(),
  createdAt: time("created_at").notNull().defaultNow(),
}, (t) => [
  check("admin_audit_logs_action", sql`length(btrim(${t.action})) > 0`),
  check("admin_audit_logs_target_type", sql`length(btrim(${t.targetType})) > 0`),
  check("admin_audit_logs_outcome", sql`${t.outcome} IN ('success', 'denied', 'error')`),
  index("admin_audit_logs_created_idx").on(t.createdAt, t.id),
  index("admin_audit_logs_actor_created_idx").on(t.actorUserId, t.createdAt),
  index("admin_audit_logs_target_idx").on(t.targetType, t.targetId),
]);
