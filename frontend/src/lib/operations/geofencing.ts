import { z } from "zod";
import { type Boundary, type Position } from "./workflow";
import { maxSimulationPoints, samePosition, zoneGeometryIssue } from "./geofencing-map";
import substances from "./geofencing-substances.json";
import restrictions from "./geofencing-restrictions.json";

export const farmers = ["Amina", "Bilal", "Hassan", "Sana"] as const;
const euCountries = ["AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU",
  "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK"] as const;
export const destinations = restrictions.destinations;
export const substanceCatalog = [...substances.entries, ...restrictions.substances].sort((a, b) => a.name.localeCompare(b.name));
const nationalRestrictions: Record<string, readonly string[]> = restrictions.reportedRestrictions;
const isEuCountry = (country: string) => (euCountries as readonly string[]).includes(country);
export const reportedRestrictionSource = restrictions.source;
export const reportedRestrictionEdition = restrictions.edition;

export function reportedRestrictionFlags(destination: string, treatments: string[]) {
  const national = Object.hasOwn(nationalRestrictions, destination) ? nationalRestrictions[destination] : [];
  const regional = isEuCountry(destination) ? nationalRestrictions.EU : [];
  const reported = new Set([...national, ...regional]);
  return [...new Set(treatments)].filter(id => reported.has(id));
}

export function hasReportedRestrictionCoverage(destination: string) {
  return Object.hasOwn(nationalRestrictions, destination) || isEuCountry(destination);
}

const rules = [
  { id: "eu-548", standard: "Commission Regulation (EU) 2020/1085", url: "https://eur-lex.europa.eu/eli/reg/2020/1085/oj/eng" },
  { id: "eu-549", standard: "Commission Regulation (EU) 2020/1085", url: "https://eur-lex.europa.eu/eli/reg/2020/1085/oj/eng" },
  { id: "eu-867", standard: "Commission Regulation (EU) 2023/334", url: "https://eur-lex.europa.eu/eli/reg/2023/334/oj/eng" },
  { id: "eu-796", standard: "Commission Regulation (EU) 2023/334", url: "https://eur-lex.europa.eu/eli/reg/2023/334/oj/eng" },
] as const;

export function dispatchFlags(destination: string, treatments: string[]) {
  return isEuCountry(destination) ? rules.filter(rule => treatments.includes(rule.id)) : [];
}

export function harvestTreatments(crop: Crop) {
  return crop.harvest?.treatments ?? crop.treatments;
}

function checkedTreatments(ids: string[]) {
  requireThat(ids.every(id => substanceCatalog.some(item => item.id === id)), "invalidTreatment");
  return [...new Set(ids)];
}

export function substanceName(id: string) {
  return substanceCatalog.find(item => item.id === id)?.name ?? id;
}

export const stages = ["pending", "declined", "approved", "assigned", "harvested", "inventory", "warehouse", "packed", "dispatched", "cancelled"] as const;
type Stage = typeof stages[number];
type Farmer = typeof farmers[number];
type Destination = typeof destinations[number];
export type ZoneKind = "farm" | "block" | "warehouse";
export type Zone = { id: string; kind: ZoneKind; name: string; boundary: Boundary; farmId?: string };
type Planting = { id: string; blockId: string; fruit: string; variety: string; trees: number };
type Shipment = { token: string; destination: Destination; consignee: string; carrier: string; at: string };
export type Crop = {
  id: string; blockId: string; fruit: string; variety: string; grower: Farmer; due: string; treatments: string[];
  submittedAt: string; stage: Stage; reviewedAt?: string; rejection?: string; assignee?: Farmer;
  harvest?: { grams: number; at: string; treatments?: string[] }; receivedAt?: string; warehouseId?: string;
  packing?: { packages: number; grams: number; label: string; at: string }; shipment?: Shipment; simulation?: Position[];
};
export type FenceState = { revision: number; zones: Zone[]; plantings: Planting[]; crops: Crop[] };
export type Role = "supervisor" | "farmer" | "warehouse";
export type Actor = { role: Role; farmer: Farmer };

const name = z.string().trim().min(1).max(120);
const id = z.uuid();
const quantity = z.number().int().positive().max(1_000_000_000);
const date = z.iso.date();
const treatmentList = z.array(name).max(40);
const position = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);
const boundary = z.object({
  type: z.literal("Polygon"),
  coordinates: z.tuple([z.array(position).min(4).max(501)]),
});
const target = { cropId: id };
export const fenceAction = z.discriminatedUnion("type", [
  z.object({ type: z.literal("zone"), kind: z.enum(["farm", "block", "warehouse"]), name, boundary, farmId: id.optional() }),
  z.object({ type: z.literal("plant"), blockId: id, fruit: name, variety: name, trees: quantity }),
  z.object({ type: z.literal("cultivate"), plantingId: id, due: date, treatments: treatmentList }),
  z.object({ type: z.literal("approve"), ...target }),
  z.object({ type: z.literal("decline"), ...target, reason: name }),
  z.object({ type: z.literal("assign"), ...target, farmer: z.enum(farmers) }),
  z.object({ type: z.literal("harvest"), ...target, grams: quantity, treatments: treatmentList.optional() }),
  z.object({ type: z.literal("receive"), ...target }),
  z.object({ type: z.literal("warehouse"), ...target, warehouseId: id }),
  z.object({ type: z.literal("pack"), ...target, packages: quantity, grams: quantity, label: name }),
  z.object({ type: z.literal("dispatch"), ...target, destination: z.enum(destinations), consignee: name, carrier: name }),
  z.object({ type: z.literal("cancel"), ...target }),
  z.object({ type: z.literal("simulation"), ...target, path: z.array(position).min(2).max(maxSimulationPoints) }),
]);
export type FenceAction = z.infer<typeof fenceAction>;
export const fenceRequest = z.object({
  revision: z.number().int().nonnegative(),
  actor: z.object({ role: z.enum(["supervisor", "farmer", "warehouse"]), farmer: z.enum(farmers) }),
  action: fenceAction,
});

export class FenceError extends Error {}
function requireThat(condition: unknown, key: string): asserts condition {
  if (!condition) throw new FenceError(key);
}

export function calendarDay(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return [year, month, day].join("-");
}

export function transition(state: FenceState, actor: Actor, action: FenceAction, now: Date, uuid: () => string): FenceState {
  const role = action.type === "cultivate" || action.type === "harvest" ? "farmer" : action.type === "pack" ? "warehouse" : "supervisor";
  requireThat(actor.role === role, "wrongRole");
  const next = structuredClone(state);
  const at = now.toISOString();
  next.revision++;
  if (action.type === "zone") {
    const problem = zoneGeometryIssue(action.kind, action.boundary, next.zones, action.farmId);
    if (problem) throw new FenceError(problem);
    next.zones.push({ id: uuid(), kind: action.kind, name: action.name, boundary: action.boundary,
      ...(action.kind === "block" ? { farmId: action.farmId } : {}) });
    return next;
  }
  if (action.type === "plant") {
    requireThat(next.zones.some(zone => zone.kind === "block" && zone.id === action.blockId), "missingBlock");
    const normalize = (s: string) => s.normalize("NFKC").toLocaleLowerCase("en");
    requireThat(!next.plantings.some(item => item.blockId === action.blockId &&
      normalize(item.fruit) === normalize(action.fruit) && normalize(item.variety) === normalize(action.variety)), "duplicatePlanting");
    next.plantings.push({ id: uuid(), blockId: action.blockId, fruit: action.fruit, variety: action.variety, trees: action.trees });
    return next;
  }
  if (action.type === "cultivate") {
    const planting = next.plantings.find(item => item.id === action.plantingId);
    requireThat(planting, "missingPlanting");
    requireThat(action.due >= calendarDay(now), "invalidHarvestDate");
    next.crops.push({ id: uuid(), blockId: planting.blockId, fruit: planting.fruit, variety: planting.variety,
      grower: actor.farmer, due: action.due, treatments: checkedTreatments(action.treatments), submittedAt: at, stage: "pending" });
    return next;
  }
  const crop = next.crops.find(item => item.id === action.cropId);
  requireThat(crop, "missingCrop");
  switch (action.type) {
    case "approve":
    case "decline":
      requireThat(crop.stage === "pending", "invalidStage");
      crop.stage = action.type === "approve" ? "approved" : "declined";
      crop.reviewedAt = at;
      if (action.type === "decline") crop.rejection = action.reason;
      break;
    case "assign":
      requireThat(crop.stage === "approved" && crop.due <= calendarDay(now), "notReady");
      crop.stage = "assigned";
      crop.assignee = action.farmer;
      break;
    case "harvest":
      requireThat(crop.stage === "assigned" && crop.assignee === actor.farmer, "notAssigned");
      crop.stage = "harvested";
      crop.harvest = { grams: action.grams, at, treatments: checkedTreatments(action.treatments ?? crop.treatments) };
      break;
    case "receive":
      requireThat(crop.stage === "harvested", "invalidStage");
      crop.stage = "inventory";
      crop.receivedAt = at;
      break;
    case "warehouse":
      requireThat(crop.stage === "inventory", "invalidStage");
      requireThat(next.zones.some(zone => zone.id === action.warehouseId && zone.kind === "warehouse"), "missingWarehouse");
      crop.stage = "warehouse";
      crop.warehouseId = action.warehouseId;
      break;
    case "pack":
      requireThat(crop.stage === "warehouse" && crop.harvest, "invalidStage");
      requireThat(action.grams <= crop.harvest.grams && action.grams >= action.packages, "invalidPackingWeight");
      crop.stage = "packed";
      crop.packing = { grams: action.grams, packages: action.packages, label: action.label, at };
      break;
    case "dispatch":
      requireThat(crop.stage === "packed", "invalidStage");
      const treatments = harvestTreatments(crop);
      requireThat(!dispatchFlags(action.destination, treatments).length &&
        !reportedRestrictionFlags(action.destination, treatments).length, "dispatchHeld");
      crop.stage = "dispatched";
      crop.shipment = { token: uuid(), destination: action.destination, consignee: action.consignee, carrier: action.carrier, at };
      break;
    case "simulation":
      requireThat(crop.warehouseId && ["warehouse", "packed", "dispatched"].includes(crop.stage), "invalidStage");
      requireThat(action.path.some((point, index) => index > 0 && !samePosition(point, action.path[index - 1])), "emptySimulation");
      crop.simulation = action.path;
      break;
    case "cancel":
      requireThat(crop.stage === "packed", "invalidStage");
      crop.stage = "cancelled";
      break;
  }
  return next;
}

export function traceShipment(state: FenceState, token: string) {
  const crop = state.crops.find(item => item.shipment?.token === token);
  if (!crop?.shipment || !crop.packing || !crop.harvest) return null;
  const block = state.zones.find(zone => zone.id === crop.blockId);
  const farm = state.zones.find(zone => zone.id === block?.farmId);
  const warehouse = state.zones.find(zone => zone.id === crop.warehouseId);
  if (!block || !farm || !warehouse) return null;
  return {
    fruit: crop.fruit, variety: crop.variety, destination: crop.shipment.destination,
    submittedAt: crop.submittedAt, approvedAt: crop.reviewedAt, harvestedAt: crop.harvest.at,
    warehouseAt: crop.packing.at, dispatchedAt: crop.shipment.at,
    grams: crop.packing.grams, packages: crop.packing.packages, label: crop.packing.label,
    farm, block, warehouse, simulation: crop.simulation,
  };
}
export type ShipmentTrace = NonNullable<ReturnType<typeof traceShipment>>;
