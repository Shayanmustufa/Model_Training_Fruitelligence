import { z } from "zod";
import { cropStages, type Command } from "./workflow";
import { clearanceEvidence } from "./assurance-contract";
import { catalogKinds } from "./catalog";
import { fieldMeasurements, qualityMeasurements, type MeasurementSpecification } from "./field-measurements";

const code = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9-]{0,63}$/);
const weight = z.number().int().min(0).max(999_999_999_999);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = z.string().trim().min(1).max(4000);
const storage = z.string().regex(/^(warehouse|bin-[a-zA-Z0-9][a-zA-Z0-9-]{0,63})$/);
const allocation = z.object({ lot: code, grams: weight, storage: storage.optional() }).strict();
const shortText = text.max(160);
const packing = z.object({ packagingCode: code, labelRevision: shortText, storageInstructions: shortText, bestBefore: date.optional() }).strict();
const shipping = z.object({ consignee: shortText, carrier: shortText, dispatchDate: date, documentRef: shortText, seal: shortText.optional() }).strict();
function measurementSchema<K extends string>(specs: Record<K, MeasurementSpecification>) {
  return z.object(Object.fromEntries((Object.keys(specs) as K[]).map(key => {
    const { min, max, integer } = specs[key];
    const value = z.number().min(min).max(max);
    return [key, (integer ? value.int() : value).optional()];
  })) as Record<K, z.ZodOptional<z.ZodNumber>>).strict().optional();
}
const measurements = measurementSchema(fieldMeasurements);
const cultivation = z.object({
  origin: shortText, declaration: z.enum(["none", "recorded"]),
  applications: z.array(z.object({ substance: shortText, product: shortText, appliedOn: date, purpose: shortText,
    quantityAndUnit: shortText, recordRef: shortText }).strict()).max(50),
  measurements,
}).strict();
export const catalogEntryInput = z.object({
  id: code, kind: z.enum(catalogKinds), name: shortText, aliases: z.array(shortText).max(40), source: shortText,
  commodityId: code.optional(),
  steps: z.array(z.object({ code, name: shortText, optional: z.boolean() }).strict()).min(1).max(20).optional(),
}).strict();
const boundary = z.object({
    type: z.literal("Polygon"), coordinates: z.tuple([z.array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])).min(4).max(501)]),
}).strict();
const boundaryEvidence = z.object({ source: shortText, surveyedOn: date, accuracyMetres: z.number().min(0).max(10000).optional() }).strict().optional();
const input = z.discriminatedUnion("type", [
  z.object({ type: z.literal("boundary"), site: z.enum(["farm", "plot"]), boundary, evidence: boundaryEvidence }).strict(),
  z.object({ type: z.literal("save-plot"), plotId: code, name: shortText, boundary, evidence: boundaryEvidence }).strict(),
  z.object({ type: z.literal("add-planting"), plotId: code, planting: z.object({
    id: code, commodityId: code, varietyId: code, trees: z.number().int().positive(),
  }).strict() }).strict(),
  z.object({ type: z.literal("start-cycle"), cycleId: code, plotId: code, varietyId: code, season: shortText, plantingId: code.optional() }).strict(),
  z.object({ type: z.literal("report"), notes: text, treatment: text, cultivation, cycleId: code.optional() }).strict(),
  z.object({ type: z.literal("submit"), cycleId: code.optional() }).strict(),
  z.object({ type: z.literal("withdraw-report"), reason: shortText, cycleId: code.optional() }).strict(),
  z.object({ type: z.literal("review"), approve: z.boolean(), reason: text, cycleId: code.optional() }).strict(),
  z.object({ type: z.literal("stage"), stage: z.enum(cropStages), cycleId: code.optional(),
    observation: z.object({ date, evidence: text, measurements }).strict().optional(),
  }).strict(),
  z.object({ type: z.literal("field-observation"), cycleId: code, observation: z.object({ date, evidence: text, measurements }).strict() }).strict(),
  z.object({ type: z.literal("finish-harvest"), cycleId: code.optional() }).strict(),
  z.object({ type: z.literal("harvest"), lot: code, grams: weight, date, cycleId: code.optional() }).strict(),
  z.object({ type: z.literal("amend-harvest-evidence"), lot: code, reason: shortText }).strict(),
  z.object({ type: z.literal("pickup"), lot: code, grams: weight, transfer: z.object({
    reference: code, destination: code, carrier: shortText, vehicle: shortText.optional(),
  }).strict().optional() }).strict(),
  z.object({ type: z.literal("facility"), facility: z.object({ id: code, name: shortText, kind: z.enum(["warehouse", "packing", "collection"]),
    position: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]).optional() }).strict() }).strict(),
  z.object({ type: z.literal("storage-bin"), bin: z.object({ id: code, facility: code, name: shortText }).strict() }).strict(),
  z.object({ type: z.literal("receipt"), lot: code, accepted: weight, rejected: weight, receiptRef: code, storage: storage.optional(), transferRef: code.optional() }).strict(),
  z.object({ type: z.literal("close-transfer"), transferRef: code, outstandingGrams: weight, reason: shortText }).strict(),
  z.object({ type: z.literal("relocate"), lot: code, from: storage, to: storage, grams: weight, reason: shortText }).strict(),
  z.object({ type: z.literal("reverse-move"), movement: z.string().regex(/^[a-zA-Z0-9-]{3,90}$/), reason: shortText }).strict(),
  z.object({ type: z.literal("record-count"), reference: code, lot: code, location: storage, observed: weight, evidence: shortText }).strict(),
  z.object({ type: z.literal("review-count"), reference: code, decision: z.enum(["approve", "reject"]), reason: shortText }).strict(),
  z.object({ type: z.literal("catalog-add"), entry: catalogEntryInput }).strict(),
  z.object({ type: z.literal("catalog-link-variety"), entryId: code, commodityId: code }).strict(),
  z.object({ type: z.literal("catalog-retire"), entryId: code, reason: shortText }).strict(),
  z.object({ type: z.literal("catalog-merge"), entryId: code, targetId: code, reason: shortText }).strict(),
  z.object({ type: z.literal("start-run"), run: code, templateId: code, line: shortText, sourceLot: code.optional() }).strict(),
  z.object({ type: z.literal("run-step"), run: code, step: code, result: z.enum(["done", "skipped"]), evidence: text }).strict(),
  z.object({ type: z.literal("process"), run: code, inputs: z.array(allocation.extend({ storage: z.union([storage, z.literal("return-rework")]).optional() })).min(1).max(100), outputs: z.array(allocation.extend({ grade: text })).min(1).max(100), loss: weight, note: text }).strict(),
  z.object({ type: z.literal("review-quality"), lot: code, review: z.object({
    decision: z.enum(["hold", "pass"]), reference: shortText, notes: text,
    measurements: measurementSchema(qualityMeasurements),
    model: z.object({ name: shortText, version: shortText, confidencePercent: z.number().min(0).max(100), evidenceRef: shortText,
      predictedVariety: shortText.optional(),
    }).strict().optional(),
  }).strict() }).strict(),
  z.object({ type: z.literal("pack"), lot: code, serial: code, grams: weight, storage: storage.optional(),
    packing,
  }).strict(),
  z.object({ type: z.literal("pack-mixed"), contents: z.array(allocation).min(2).max(20), serial: code, packing }).strict(),
  z.object({ type: z.literal("shipment"), shipment: code, destination: shortText, boxes: z.array(code).min(1).max(100), shipping: shipping.optional() }).strict(),
  z.object({ type: z.literal("shipping-details"), shipment: code, shipping }).strict(),
  z.object({ type: z.literal("shipment-document"), shipment: code, document: z.object({
    code, reference: shortText, issuer: shortText, issuedOn: date, expiresOn: date.optional(),
  }).strict() }).strict(),
  z.object({ type: z.literal("withdraw-shipment-document"), shipment: code, code, reason: shortText }).strict(),
  z.object({ type: z.literal("cancel-shipment"), shipment: code, reason: shortText }).strict(),
  z.object({ type: z.literal("return-packages"), shipment: code, boxes: z.array(code).min(1).max(100), reason: shortText }).strict(),
  z.object({ type: z.literal("review-return"), serial: code, evidence: shortText, disposition: z.discriminatedUnion("decision", [
    z.object({ decision: z.literal("discard") }).strict(), z.object({ decision: z.literal("rework"), lot: code }).strict(),
  ]) }).strict(),
  z.object({ type: z.literal("assess"), shipment: code, evidence: clearanceEvidence }).strict(),
  z.object({ type: z.literal("release"), shipment: code }).strict(),
  z.object({ type: z.literal("dispatch"), shipment: code }).strict(),
  z.object({ type: z.literal("deliver"), shipment: code, reference: shortText }).strict(),
  z.object({ type: z.literal("revoke-label"), serial: code, scope: z.literal("consignment").optional() }).strict(),
  z.object({ type: z.literal("replace-label"), serial: code, reason: shortText, scope: z.literal("consignment").optional() }).strict(),
  z.object({ type: z.literal("recall"), lot: code }).strict(),
]);

export const liveRequest = z.object({
  commandId: code,
  expectedRevision: z.number().int().min(0).max(2_147_483_647),
  input,
}).strict();

export const operationSiteId = code;
export type LiveRequest = z.infer<typeof liveRequest>;
export type LiveInput = LiveRequest["input"];
export type LiveCommand = Exclude<Command, { type: "evaluate" }>;
