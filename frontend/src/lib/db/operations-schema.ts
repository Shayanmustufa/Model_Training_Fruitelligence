import { sql } from "drizzle-orm";
import { check, customType, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique } from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import type { FenceState } from "../operations/geofencing";
import type { OperationRole } from "../operations/permissions";
import type { Command, Workflow } from "../operations/workflow";
import type { ReviewedRules } from "../operations/assurance-contract";
import type { InventoryEnvelope } from "../operations/inventory-envelope";

export const operationSites = pgTable("exhibition_operation_sites", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  revision: integer("revision").notNull().default(0),
  snapshot: jsonb("snapshot").$type<Omit<Workflow, "events">>().notNull(),
}, table => [check("exhibition_operation_site_revision", sql`${table.revision} >= 0`)]);

export const operationAssignments = pgTable("exhibition_operation_assignments", {
  siteId: text("site_id").notNull().references(() => operationSites.id),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  role: text("role").$type<OperationRole>().notNull(),
}, table => [
  primaryKey({ columns: [table.userId, table.siteId, table.role] }),
  check("exhibition_operation_role", sql`${table.role} in ('farmer', 'supervisor', 'warehouse', 'processor', 'compliance', 'dispatch', 'auditor')`),
]);

export const operationEvents = pgTable("exhibition_operation_events", {
  siteId: text("site_id").notNull().references(() => operationSites.id),
  revision: integer("revision").notNull(),
  commandId: text("command_id").notNull(),
  actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
  command: jsonb("command").$type<Command>().notNull(),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [
  primaryKey({ columns: [table.siteId, table.revision] }),
  unique("exhibition_operation_command_per_site").on(table.siteId, table.commandId),
  check("exhibition_operation_event_revision", sql`${table.revision} > 0`),
]);

export const operationRuleSets = pgTable("exhibition_operation_rule_sets", {
  version: text("version").primaryKey(),
  rules: jsonb("rules").$type<ReviewedRules>().notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull().defaultNow(),
  retiredAt: timestamp("retired_at", { withTimezone: true }),
  supersededBy: text("superseded_by"),
}, table => [
  foreignKey({ name: "operation_rule_replacement_fk", columns: [table.supersededBy], foreignColumns: [table.version] }),
  check("operation_rule_replacement_state", sql`${table.supersededBy} is null or (${table.retiredAt} is not null and ${table.supersededBy} <> ${table.version})`),
]);

export const operationTraceTokens = pgTable("exhibition_operation_trace_tokens", {
  siteId: text("site_id").notNull().references(() => operationSites.id),
  packageSerial: text("package_serial").notNull(),
  token: text("token").notNull().unique(),
  issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, table => [
  primaryKey({ columns: [table.siteId, table.packageSerial] }),
  check("exhibition_operation_trace_token_format", sql`${table.token} ~ '^[A-Za-z0-9_-]{43}$'`),
]);

export const operationConsignmentTokens = pgTable("exhibition_operation_consignment_tokens", {
  siteId: text("site_id").notNull().references(() => operationSites.id),
  consignmentId: text("consignment_id").notNull(),
  token: text("token").notNull().unique(),
  issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, table => [
  primaryKey({ columns: [table.siteId, table.consignmentId] }),
  check("operation_consignment_token_format", sql`${table.token} ~ '^[A-Za-z0-9_-]{43}$'`),
]);

export const operationInventoryOutbox = pgTable("exhibition_operation_inventory_outbox", {
  siteId: text("site_id").notNull(),
  revision: integer("revision").notNull(),
  envelope: jsonb("envelope").$type<InventoryEnvelope>().notNull(),
  acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
  receipt: text("receipt"),
}, table => [
  primaryKey({ columns: [table.siteId, table.revision] }),
  foreignKey({ name: "operation_inventory_outbox_event_fk", columns: [table.siteId, table.revision], foreignColumns: [operationEvents.siteId, operationEvents.revision] }),
  index("operation_inventory_outbox_pending_idx").on(table.siteId, table.revision).where(sql`${table.acknowledgedAt} is null`),
  check("operation_inventory_outbox_ack", sql`(${table.acknowledgedAt} is null) = (${table.receipt} is null)`),
]);

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });
export const operationAttachments = pgTable("exhibition_operation_attachments", {
  siteId: text("site_id").notNull(),
  id: text("id").notNull(),
  revision: integer("revision").notNull(),
  mediaType: text("media_type").notNull(),
  sha256: text("sha256").notNull(),
  bytes: bytea("bytes").notNull(),
}, table => [
  primaryKey({ columns: [table.siteId, table.id] }),
  foreignKey({ name: "operation_attachment_event_fk", columns: [table.siteId, table.revision], foreignColumns: [operationEvents.siteId, operationEvents.revision] }),
  check("operation_attachment_size", sql`octet_length(${table.bytes}) BETWEEN 1 AND 2097152`),
  check("operation_attachment_type", sql`${table.mediaType} IN ('application/pdf','image/jpeg','image/png')`),
]);

export const geofencingWorkspaces = pgTable("geofencing_preview_workspaces", {
  id: text("id").primaryKey(),
  revision: integer("revision").notNull(),
  snapshot: jsonb("snapshot").$type<FenceState>().notNull(),
}, table => [
  check("geofencing_preview_workspace_id", sql`${table.id} = 'preview'`),
  check("geofencing_preview_workspace_revision", sql`${table.revision} >= 0 and (${table.snapshot}->>'revision')::integer is not distinct from ${table.revision}`),
]);
