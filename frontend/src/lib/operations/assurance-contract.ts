import { z } from "zod";
import type { Evidence, RuleSet } from "./compliance";

const label = z.string().trim().min(1).max(160);
const ref = z.string().trim().min(1).max(500);
const code = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9-]{0,63}$/);
const nonnegative = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const date = z.string().refine(value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value, "Use a real date in YYYY-MM-DD format.");
const interval = z.object({ from: date, until: date.optional() });
const applicable = interval.extend({ id: code, jurisdiction: label, commodity: label, substance: label, source: ref });
const origin = applicable.extend({
  status: z.enum(["permitted", "restricted", "prohibited"]), preHarvestDays: nonnegative.optional(),
}).strict();
const destination = applicable.extend({
  rule: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("prohibition") }).strict(),
    z.object({ kind: z.literal("exemption") }).strict(),
    z.object({ kind: z.literal("limit"), maxMicrogramsPerKg: nonnegative, residueDefinition: label }).strict(),
  ]),
}).strict();

export const reviewedRules = z.object({
  version: code, reviewed: z.literal(true), reviewBy: date,
  coverage: z.array(interval.extend({
    market: label, commodity: label, source: ref, requiredSubstances: z.array(label).max(100),
    fallbackMarkets: z.array(label).max(10).optional(),
    requiredDocuments: z.array(code).max(40),
  }).strict()).min(1).max(100),
  origin: z.array(origin).max(2000),
  destination: z.array(destination).max(2000),
  pic: z.array(interval.extend({ jurisdiction: label, substance: label, decision: z.enum(["reviewed", "review-required"]), source: ref }).strict()).max(2000),
}).strict().superRefine((rules, context) => {
  for (const list of ["coverage", "origin", "destination", "pic"] as const) {
    rules[list].forEach((item, i) => {
      if (item.until && item.until <= item.from) context.addIssue({ code: "custom", path: [list, i, "until"], message: "End date must follow start date." });
    });
  }
});
export type ReviewedRules = z.infer<typeof reviewedRules> & RuleSet;

const sample = z.object({
  lot: code, substance: label, residueDefinition: label, source: ref, representative: z.boolean(), sampledOn: date,
  result: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("measured"), microgramsPerKg: nonnegative }).strict(),
    z.object({ kind: z.literal("below-loq"), loqMicrogramsPerKg: nonnegative }).strict(),
  ]),
}).strict();
const harvest = z.object({
  lot: code, origin: label,
  declaration: z.enum(["complete", "missing"]),
  applications: z.array(z.object({ substance: label, appliedOn: date, restrictionsVerified: z.boolean() }).strict()).max(50),
}).strict();
export const clearanceEvidence = z.object({
  ruleVersion: code,
  commodity: label,
  entryDate: date,
  harvests: z.array(harvest).max(100),
  samples: z.array(sample).max(150),
  documents: z.array(z.object({ code, evidence: ref }).strict()).max(40),
}).strict().superRefine((evidence, context) => {
  for (const [field, keys] of [["harvests", evidence.harvests.map(item => item.lot)], ["documents", evidence.documents.map(item => item.code)]] as const) {
    if (new Set(keys).size !== keys.length) context.addIssue({ code: "custom", path: [field], message: "Duplicate reference." });
  }
});
export type ClearanceEvidence = z.infer<typeof clearanceEvidence>;
export type ClearanceEvaluation = ReturnType<typeof import("./compliance").evaluateClearance>;

export function evidenceForMarket(rules: ReviewedRules, market: string, submitted: ClearanceEvidence) {
  const coverage = rules.coverage.filter(item => item.market === market && item.commodity === submitted.commodity &&
    item.from <= submitted.entryDate && (!item.until || submitted.entryDate < item.until));
  const applicable = coverage.length === 1 ? coverage[0] : undefined;
  return {
    fallbackMarkets: applicable?.fallbackMarkets ?? [],
    requiredDocuments: (applicable?.requiredDocuments ?? []).map(code => ({
      code, evidence: submitted.documents.find(document => document.code === code)?.evidence,
    })),
  } satisfies Pick<Evidence, "fallbackMarkets" | "requiredDocuments">;
}
