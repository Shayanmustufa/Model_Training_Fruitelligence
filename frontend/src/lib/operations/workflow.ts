import { evaluateClearance, type RuleSet } from "./compliance";
import type { ClearanceEvidence, ClearanceEvaluation } from "./assurance-contract";
import { catalogKinds, findCatalogEntry, normalizeCatalogName, type CatalogEntry, type TemplateStep } from "./catalog";
import { qualityMeasurements, validMeasurements, type FieldMeasurements, type QualityMeasurements } from "./field-measurements";

export const cropStages = ["planned", "cultivated", "growing", "maturing", "harvest-ready", "harvesting", "harvested"] as const;
export type CropStage = typeof cropStages[number] | "active";
export const operatorCropStages = ["planned", "active", "harvested"] as const;

export function operatorCropStage(stage: CropStage) {
  return stage === "planned" || stage === "harvested" ? stage : "active";
}
export type Position = [longitude: number, latitude: number];
export type Boundary = { type: "Polygon"; coordinates: [Position[]] };
export type BoundaryEvidence = { source: string; surveyedOn: string; accuracyMetres?: number };
export type BoundaryRevisionEvidence = BoundaryEvidence & { revision: number; commandId: string; recordedAt: string };
export type Allocation = { lot: string; grams: number; storage?: string };
export type Lot = { id: string; parents: string[]; grams: number; date: string; grade?: string; plotRevision?: number; reportRevision?: number; quality?: QualityReview; pendingStorage?: string; runId?: string; cycleId?: string; plotId?: string; returnInput?: boolean };
export type Movement = { id: string; lot: string; from: string; to: string; grams: number; reversible?: boolean; reverses?: string; reason?: string };
export type StockCount = {
  reference: string; lot: string; location: string; expected: number; observed: number;
  evidence: string; recordedAt: string; commandId: string; lastMovement?: string;
  status: "pending" | "approved" | "rejected"; reviewReason?: string; reviewedAt?: string;
};
export type PackingDetails = { packagingCode: string; labelRevision: string; storageInstructions: string; bestBefore?: string };
export type Package = { serial: string; lot: string; grams: number; recalled: boolean; returnedAt?: string; packing?: PackingDetails & { packedAt: string };
  contents?: Allocation[];
  returnDisposition?: { decision: "discard" | "rework"; evidence: string; at: string; reworkLot?: string } };
export type Facility = { id: string; name: string; kind: "warehouse" | "packing" | "collection"; position?: Position };
export type StorageBin = { id: string; facility: string; name: string };
export type TransferDetails = { reference: string; destination: string; carrier: string; vehicle?: string };
export type StockTransfer = TransferDetails & { lot: string; grams: number; dispatchedAt: string; accepted: number; rejected: number;
  shortage?: { grams: number; reason: string; at: string } };
export type ShippingDetails = { consignee: string; carrier: string; dispatchDate: string; documentRef: string; seal?: string };
export type QualityReview = { decision: "hold" | "pass"; reference: string; notes: string; at: string; attachmentId?: string; measurements?: QualityMeasurements; model?: { name: string; version: string; confidencePercent: number; evidenceRef: string; predictedVariety?: string } };
export type ProcessingRun = {
  id: string; templateId: string; templateName: string; templateSource: string; line: string; startedAt: string;
  steps: TemplateStep[]; records: { code: string; result: "done" | "skipped"; evidence: string; at: string }[];
  sourceLot?: string; doneAt?: string; inputs?: Allocation[]; outputs?: Allocation[]; loss?: number; note?: string;
};
export type Clearance = "pass" | "hold" | "blocked";
export type ShipmentDocument = { code: string; reference: string; issuer: string; issuedOn: string; expiresOn?: string; attachmentId?: string };
export type Shipment = { id: string; destination: string; boxes: string[]; state: "draft" | "ready" | "dispatched" | "delivered" | "cancelled" | "returned"; clearance?: Clearance; reason?: string; assessment?: ClearanceEvaluation & { entryDate: string; attachmentId?: string }; shipping?: ShippingDetails; deliveryRef?: string; cancellationReason?: string; documents?: ShipmentDocument[] };
export type FieldTreatment = { substance: string; product: string; appliedOn: string; purpose: string; quantityAndUnit: string; recordRef: string };
export type CultivationDetails = { origin: string; declaration: "none" | "recorded"; applications: FieldTreatment[]; measurements?: FieldMeasurements };
export type Report = { notes: string; treatment: string; cultivation?: CultivationDetails; status: "draft" | "submitted" | "changes-requested" | "approved" | "withdrawn"; review?: string; commandId?: string; cycleId?: string; plotRevision?: number; attachmentId?: string };
export type Planting = { id: string; commodityId: string; varietyId: string; trees: number };
export type CultivationPlot = { id: string; name: string; boundaries: Boundary[]; evidence?: BoundaryRevisionEvidence[]; plantings?: Planting[] };
type StageObservation = { date: string; evidence: string; measurements?: FieldMeasurements };
export type CropCycle = { id: string; planting?: Planting; plotId: string; varietyId: string; varietyName: string; season: string; stage: CropStage; startedAt: string;
  observations?: (StageObservation & { stage: CropStage; recordedAt: string })[] };
type CommandData =
  | { type: "boundary"; site: "farm" | "plot"; boundary: Boundary; evidence?: BoundaryEvidence }
  | { type: "save-plot"; plotId: string; name: string; boundary: Boundary; evidence?: BoundaryEvidence }
  | { type: "add-planting"; plotId: string; planting: Planting }
  | { type: "start-cycle"; cycleId: string; plotId: string; varietyId: string; season: string; plantingId?: string }
  | { type: "report"; notes: string; treatment: string; cultivation?: CultivationDetails; cycleId?: string }
  | { type: "submit"; cycleId?: string }
  | { type: "withdraw-report"; reason: string; cycleId?: string }
  | { type: "review"; approve: boolean; reason: string; cycleId?: string }
  | { type: "stage"; stage: CropStage; cycleId?: string; observation?: StageObservation }
  | { type: "field-observation"; cycleId: string; observation: StageObservation }
  | { type: "finish-harvest"; cycleId?: string }
  | { type: "harvest"; lot: string; grams: number; date: string; cycleId?: string }
  | { type: "amend-harvest-evidence"; lot: string; reason: string }
  | { type: "pickup"; lot: string; grams: number; transfer?: TransferDetails }
  | { type: "facility"; facility: Facility }
  | { type: "storage-bin"; bin: StorageBin }
  | { type: "receipt"; lot: string; accepted: number; rejected: number; receiptRef?: string; storage?: string; transferRef?: string }
  | { type: "close-transfer"; transferRef: string; outstandingGrams: number; reason: string }
  | { type: "relocate"; lot: string; from: string; to: string; grams: number; reason: string }
  | { type: "reverse-move"; movement: string; reason: string }
  | { type: "record-count"; reference: string; lot: string; location: string; observed: number; evidence: string }
  | { type: "review-count"; reference: string; decision: "approve" | "reject"; reason: string }
  | { type: "catalog-add"; entry: CatalogEntry }
  | { type: "catalog-link-variety"; entryId: string; commodityId: string }
  | { type: "catalog-retire"; entryId: string; reason: string }
  | { type: "catalog-merge"; entryId: string; targetId: string; reason: string }
  | { type: "start-run"; run: string; templateId: string; line: string; sourceLot?: string }
  | { type: "run-step"; run: string; step: string; result: "done" | "skipped"; evidence: string }
  | { type: "process"; run?: string; inputs: Allocation[]; outputs: (Allocation & { grade: string })[]; loss: number; note: string }
  | { type: "review-quality"; lot: string; review: Omit<QualityReview, "at" | "attachmentId"> }
  | { type: "pack"; lot: string; serial: string; grams: number; storage?: string; packing?: PackingDetails }
  | { type: "pack-mixed"; contents: Allocation[]; serial: string; packing: PackingDetails }
  | { type: "shipment"; shipment: string; destination: string; boxes: string[]; shipping?: ShippingDetails }
  | { type: "shipping-details"; shipment: string; shipping: ShippingDetails }
  | { type: "shipment-document"; shipment: string; document: ShipmentDocument }
  | { type: "withdraw-shipment-document"; shipment: string; code: string; reason: string }
  | { type: "cancel-shipment"; shipment: string; reason: string }
  | { type: "return-packages"; shipment: string; boxes: string[]; reason: string }
  | { type: "review-return"; serial: string; evidence: string; disposition: { decision: "discard" } | { decision: "rework"; lot: string } }
  | { type: "evaluate"; shipment: string; evidence: "complete" | "missing" | "violation" }
  | { type: "assess"; shipment: string; evidence: ClearanceEvidence; decision: ClearanceEvaluation }
  | { type: "release" | "dispatch"; shipment: string }
  | { type: "deliver"; shipment: string; reference?: string }
  | { type: "revoke-label"; serial: string; scope?: "consignment" }
  | { type: "replace-label"; serial: string; reason: string; scope?: "consignment" }
  | { type: "recall"; lot: string };
export type Command = CommandData & { id: string; at: string };
export function acceptsAttachment(type: Command["type"]) {
  return type === "report" || type === "shipment-document" || type === "review-quality" || type === "assess";
}
export type Workflow = {
  stage: CropStage;
  boundaries: Record<"farm" | "plot", Boundary[]>;
  reports: Report[];
  lots: Lot[];
  movements: Movement[];
  packages: Package[];
  shipments: Shipment[];
  facilities?: Facility[];
  bins?: StorageBin[];
  transfers?: StockTransfer[];
  stockCounts?: StockCount[];
  recalledLots?: string[];
  plots?: CultivationPlot[];
  boundaryEvidence?: Partial<Record<"farm" | "plot", BoundaryRevisionEvidence[]>>;
  cycles?: CropCycle[];
  catalog?: CatalogEntry[];
  runs?: ProcessingRun[];
  receiptRefs?: string[];
  events: Command[];
};
export function initialWorkflow(): Workflow {
  return { stage: "planned", boundaries: { farm: [], plot: [] }, reports: [], lots: [], movements: [], packages: [], shipments: [], events: [] };
}

function requireCondition(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

export function toGrams(value: string) {
  requireCondition(/^\d{1,9}(\.\d{1,3})?$/.test(value.trim()), "Enter kilograms with up to three decimal places.");
  const [whole, fraction = ""] = value.trim().split(".");
  return Number(whole) * 1000 + Number(fraction.padEnd(3, "0"));
}

function amount(value: number, allowZero = false) {
  requireCondition(Number.isSafeInteger(value) && value >= (allowZero ? 0 : 1) && value <= 999_999_999_999, "Invalid weight.");
}

function identifier(value: string) {
  requireCondition(/^[a-zA-Z0-9][a-zA-Z0-9-]{0,63}$/.test(value), "Use a code with letters, numbers and hyphens.");
}

export function storageLocations(state: Workflow) {
  return ["warehouse", ...(state.bins ?? []).map(bin => `bin-${bin.id}`)];
}

export function transferOutstanding(transfer: StockTransfer) {
  return transfer.grams - transfer.accepted - transfer.rejected - (transfer.shortage?.grams ?? 0);
}

export function latestFieldReport(state: Pick<Workflow, "reports">, cycleId?: string) {
  return state.reports.findLast(report => report.cycleId === cycleId);
}

export function currentFieldReport(state: Pick<Workflow, "reports">, cycleId?: string) {
  return state.reports.findLast(report => report.cycleId === cycleId && report.status !== "withdrawn");
}

export function assignedShipment(state: Workflow, serial: string) {
  return state.shipments.find(shipment => shipment.state !== "cancelled" && shipment.boxes.includes(serial));
}

function validateShipping(shipping: ShippingDetails) {
  requireCondition(shipping.consignee.trim() && shipping.carrier.trim() && shipping.documentRef.trim() &&
    /^\d{4}-\d{2}-\d{2}$/.test(shipping.dispatchDate) && Number.isFinite(Date.parse(shipping.dispatchDate)) &&
    new Date(shipping.dispatchDate).toISOString().slice(0, 10) === shipping.dispatchDate, "Enter the consignee, carrier, dispatch date and packing reference.");
}

function validateCultivation(cultivation: CultivationDetails) {
  requireCondition(!cultivation.measurements || validMeasurements(cultivation.measurements), "Enter field measurements within their stated units and ranges.");
  requireCondition(cultivation.origin.trim() && ["none", "recorded"].includes(cultivation.declaration) &&
    (cultivation.declaration === "recorded") === (cultivation.applications.length > 0),
    "Enter the origin and choose the declaration that matches the recorded applications.");
  for (const record of cultivation.applications) {
    requireCondition(record.substance.trim() && record.product.trim() && record.purpose.trim() && record.quantityAndUnit.trim() &&
      record.recordRef.trim() && /^\d{4}-\d{2}-\d{2}$/.test(record.appliedOn) && Number.isFinite(Date.parse(record.appliedOn)) &&
      new Date(record.appliedOn).toISOString().slice(0, 10) === record.appliedOn, "Each treatment requires a real date, product, substance, purpose, quantity and record reference.");
  }
}

function orientation(a: Position, b: Position, c: Position) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function onSegment(a: Position, b: Position, p: Position) {
  return Math.abs(orientation(a, b, p)) < 1e-12 &&
    p.every((value, axis) => value >= Math.min(a[axis], b[axis]) && value <= Math.max(a[axis], b[axis]));
}

export function validateBoundary(boundary: Boundary) {
  requireCondition(boundary?.type === "Polygon" && boundary.coordinates?.length === 1, "Draw a single polygon boundary.");
  const ring = boundary.coordinates[0];
  requireCondition(ring.length >= 4 && ring.length <= 501, "A boundary needs 3 to 500 vertices.");
  requireCondition(ring.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) &&
    Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90), "Coordinates must be valid longitude and latitude.");
  requireCondition(ring[0].every((coordinate, axis) => coordinate === ring.at(-1)![axis]), "Close the polygon boundary.");
  requireCondition(new Set(ring.slice(0, -1).map(p => p.join(","))).size === ring.length - 1, "A polygon cannot repeat a vertex.");
  const origin = ring[0];
  const area = ring.slice(0, -1).reduce((sum, a, i) => sum + orientation(origin, a, ring[i + 1]), 0);
  requireCondition(Math.abs(area) > 1e-12, "Boundary area is too small.");
  for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i], b = ring[i + 1];
    requireCondition(Math.abs(a[0] - b[0]) < 180, "Boundaries crossing the antimeridian require review.");
    for (let j = i + 2; j < ring.length - 1; j++) {
      if (i === 0 && j === ring.length - 2) continue;
      const c = ring[j], d = ring[j + 1];
      requireCondition(!crosses(a, b, c, d) && !onSegment(a, b, c) && !onSegment(a, b, d) &&
        !onSegment(c, d, a) && !onSegment(c, d, b), "Boundary edges must not cross or touch each other.");
    }
  }
}

function crosses(a: Position, b: Position, c: Position, d: Position) {
  return orientation(a, b, c) * orientation(a, b, d) < 0 && orientation(c, d, a) * orientation(c, d, b) < 0;
}

export function contains(boundary: Boundary, point: Position) {
  const ring = boundary.coordinates[0];
  return ring.slice(0, -1).reduce((inside, a, i) => {
    const b = ring[i + 1];
    return (a[1] > point[1]) !== (b[1] > point[1]) &&
      point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0] ? !inside : inside;
  }, false) || ring.slice(0, -1).some((a, i) => onSegment(a, ring[i + 1], point));
}

export function coversEdge(boundary: Boundary, a: Position, b: Position) {
  const ring = boundary.coordinates[0];
  const edges = ring.slice(0, -1);
  if (!contains(boundary, a) || !contains(boundary, b) ||
    edges.some((c, j) => crosses(a, b, c, ring[j + 1]))) return false;
  // Boundary vertices on the edge divide it into intervals with constant containment.
  const along = [a, b, ...edges.filter(p => onSegment(a, b, p))].sort((p, q) =>
    Math.abs(a[0] - b[0]) >= Math.abs(a[1] - b[1]) ? p[0] - q[0] : p[1] - q[1]);
  return along.slice(1).every((p, j) =>
    contains(boundary, [(p[0] + along[j][0]) / 2, (p[1] + along[j][1]) / 2]));
}

export function covers(farm: Boundary, plot: Boundary) {
  const ring = plot.coordinates[0];
  return ring.slice(0, -1).every((a, i) => coversEdge(farm, a, ring[i + 1]));
}

export function overlappingPlots(plots: Pick<CultivationPlot, "id" | "name" | "boundaries">[]) {
  const warnings: [string, string][] = [];
  const edges = (boundary: Boundary) => boundary.coordinates[0].slice(0, -1).map((point, i) =>
    [point, boundary.coordinates[0][i + 1]] as const);
  const interiorEdge = (of: ReturnType<typeof edges>, other: Boundary, otherEdges: ReturnType<typeof edges>) =>
    of.some(([start, end]) => {
      const axis = Math.abs(start[0] - end[0]) >= Math.abs(start[1] - end[1]) ? 0 : 1;
      const cuts = [start, end, ...otherEdges.map(([point]) => point).filter(point => onSegment(start, end, point))]
        .sort((a, b) => a[axis] - b[axis]);
      return cuts.slice(1).some((point, i) => {
        const middle: Position = [(point[0] + cuts[i][0]) / 2, (point[1] + cuts[i][1]) / 2];
        return contains(other, middle) && !otherEdges.some(([a, b]) => onSegment(a, b, middle));
      });
    });
  for (let i = 0; i < plots.length; i++) {
    const left = plots[i].boundaries.at(-1);
    if (!left) continue;
    const leftEdges = edges(left);
    for (const other of plots.slice(i + 1)) {
      const right = other.boundaries.at(-1);
      if (!right) continue;
      const rightEdges = edges(right);
      if (leftEdges.some(([a, b]) => rightEdges.some(([c, d]) => crosses(a, b, c, d))) ||
        interiorEdge(leftEdges, right, rightEdges) || interiorEdge(rightEdges, left, leftEdges) ||
        covers(left, right) || covers(right, left)) warnings.push([plots[i].name, other.name]);
    }
  }
  return warnings;
}

function boundaryRecord(evidence: BoundaryEvidence, revision: number, command: Command): BoundaryRevisionEvidence {
  requireCondition(evidence.source.trim() && evidence.source.length <= 160 &&
    /^\d{4}-\d{2}-\d{2}$/.test(evidence.surveyedOn) && Number.isFinite(Date.parse(evidence.surveyedOn)) &&
    new Date(evidence.surveyedOn).toISOString().slice(0, 10) === evidence.surveyedOn && evidence.surveyedOn <= command.at.slice(0, 10) &&
    (evidence.accuracyMetres === undefined || (Number.isFinite(evidence.accuracyMetres) && evidence.accuracyMetres >= 0 && evidence.accuracyMetres <= 10000)),
  "Enter a boundary source, a valid survey date, and accuracy in metres if known.");
  return { ...evidence, revision, commandId: command.id, recordedAt: command.at };
}

export function balance(state: Workflow, lot: string, location: string) {
  return state.movements.reduce((total, movement) => movement.lot !== lot ? total : total +
    (movement.to === location ? movement.grams : 0) - (movement.from === location ? movement.grams : 0), 0);
}

export function reconcileLot(state: Workflow, lot: Lot) {
  const buckets = new Map<string, number>();
  for (const movement of state.movements) {
    if (movement.lot !== lot.id) continue;
    if (movement.from !== "origin") buckets.set(movement.from, (buckets.get(movement.from) ?? 0) - movement.grams);
    buckets.set(movement.to, (buckets.get(movement.to) ?? 0) + movement.grams);
  }
  const recorded = [...buckets.values()].reduce((sum, amount) => sum + amount, 0);
  return { recorded, difference: lot.grams - recorded, negativeLocations: [...buckets]
    .filter(([location, amount]) => location !== "count-gain" && amount < 0).map(([location]) => location) };
}

export function lastStockMovement(state: Workflow, lot: string, location: string) {
  return state.movements.findLast(item => item.lot === lot && (item.from === location || item.to === location))?.id;
}

export function ancestors(state: Workflow, lotId: string) {
  const seen = new Set<string>();
  const pending = [lotId];
  const lots = new Map(state.lots.map(lot => [lot.id, lot]));
  while (pending.length) {
    const id = pending.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    pending.push(...(lots.get(id)?.parents ?? []));
  }
  return [...seen];
}

export function shipmentRoots(state: Workflow, shipment: Shipment) {
  const lineage = new Set(state.packages.filter(box => shipment.boxes.includes(box.serial)).flatMap(box => packageLineage(state, box)));
  return state.lots.filter(lot => lineage.has(lot.id) && !lot.parents.length);
}

export function packageContents(box: Package): Allocation[] {
  return box.contents ?? [{ lot: box.lot, grams: box.grams }];
}

export function packageLineage(state: Workflow, box: Package) {
  return [...new Set(packageContents(box).flatMap(item => ancestors(state, item.lot)))];
}

const demoRules: RuleSet = {
  version: "synthetic-only-v1", reviewed: true, reviewBy: "2099-12-31",
  coverage: [{ market: "DEMO", commodity: "dates", from: "2020-01-01", requiredSubstances: ["DEMO-ANALYTE"] }],
  origin: [], pic: [],
  destination: [{
    id: "demo-rule", jurisdiction: "DEMO", commodity: "dates", substance: "DEMO-ANALYTE",
    from: "2020-01-01", source: "Synthetic test rule", rule: { kind: "limit", maxMicrogramsPerKg: 100, residueDefinition: "DEMO-ANALYTE" },
  }],
};

export function applyCommand(previous: Workflow, command: Command): Workflow {
  identifier(command.id);
  requireCondition(Number.isFinite(Date.parse(command.at)), "Invalid event timestamp.");
  const replay = previous.events.find(event => event.id === command.id);
  if (replay) {
    requireCondition(JSON.stringify(replay) === JSON.stringify(command), "This command ID was already used with different data.");
    return previous;
  }
  const state = structuredClone(previous);
  const amendedLot = command.type === "amend-harvest-evidence" ? state.lots.find(lot => lot.id === command.lot) : undefined;
  const cycleId = "cycleId" in command ? command.cycleId : amendedLot?.cycleId;
  const cycle = cycleId ? state.cycles?.find(item => item.id === cycleId) : undefined;
  if (cycleId && command.type !== "start-cycle") requireCondition(cycle, "Choose a registered cultivation cycle.");
  const lastReport = latestFieldReport(state, cycleId);
  const activeReport = currentFieldReport(state, cycleId);
  const plot = cycle ? state.plots?.find(item => item.id === cycle.plotId)?.boundaries : state.boundaries.plot;
  const stage = cycle?.stage ?? state.stage;
  const updateStage = (value: CropStage) => {
    if (cycle) cycle.stage = value;
    else state.stage = value;
  };
  const shipment = "shipment" in command ? state.shipments.find(item => item.id === command.shipment) : undefined;
  const run = "run" in command ? state.runs?.find(item => item.id === command.run) : undefined;
  const existingLot = (id: string) => requireCondition(state.lots.some(lot => lot.id === id), "Choose an existing lot.");
  const newLot = (id: string) => {
    identifier(id);
    requireCondition(!state.lots.some(lot => lot.id === id), "Lot code is already in use.");
  };
  const isRecalled = (lot: string) => ancestors(state, lot).some(id => state.recalledLots?.includes(id));
  const storage = (value = "warehouse") => {
    requireCondition(storageLocations(state).includes(value), "Choose a registered storage location.");
    return value;
  };
  const move = (lot: string, from: string, to: string, grams: number, details: Pick<Movement, "reversible" | "reverses" | "reason"> = {}) => {
    if (!grams) return;
    amount(grams);
    requireCondition(from === "origin" || from === "count-gain" || balance(state, lot, from) >= grams, "The source has insufficient stock.");
    state.movements.push({ id: `${command.id}-${state.movements.length}`, lot, from, to, grams, ...details });
  };
  switch (command.type) {
    case "boundary": {
      validateBoundary(command.boundary);
      const farm = command.site === "farm" ? command.boundary : state.boundaries.farm.at(-1);
      const plot = command.site === "plot" ? command.boundary : state.boundaries.plot.at(-1);
      requireCondition(!plot || (farm && covers(farm, plot)), "The plot must be within a saved farm boundary.");
      if (command.site === "farm") requireCondition((state.plots ?? []).every(item =>
        covers(command.boundary, item.boundaries.at(-1)!)), "The farm boundary must still cover all registered plots.");
      state.boundaries[command.site].push(command.boundary);
      if (command.evidence) {
        state.boundaryEvidence ??= {};
        const records = state.boundaryEvidence[command.site] ??= [];
        records.push(boundaryRecord(command.evidence, state.boundaries[command.site].length, command));
      }
      break;
    }
    case "save-plot": {
      identifier(command.plotId);
      validateBoundary(command.boundary);
      const farm = state.boundaries.farm.at(-1);
      requireCondition(farm && command.name.trim() && covers(farm, command.boundary), "Name the plot and draw its boundary inside the farm.");
      state.plots ??= [];
      const existing = state.plots.find(item => item.id === command.plotId);
      if (existing) {
        existing.name = command.name.trim();
        existing.boundaries.push(command.boundary);
        if (command.evidence) (existing.evidence ??= []).push(boundaryRecord(command.evidence, existing.boundaries.length, command));
      } else state.plots.push({ id: command.plotId, name: command.name.trim(), boundaries: [command.boundary],
        ...(command.evidence ? { evidence: [boundaryRecord(command.evidence, 1, command)] } : {}) });
      break;
    }
    case "add-planting": {
      const block = state.plots?.find(item => item.id === command.plotId);
      const { planting } = command;
      identifier(planting.id);
      const commodity = state.catalog?.find(item => item.id === planting.commodityId);
      const variety = state.catalog?.find(item => item.id === planting.varietyId);
      requireCondition(block && commodity?.kind === "commodity" && !commodity.retired &&
        variety?.kind === "variety" && !variety.retired && variety.commodityId === commodity.id,
        "Choose an active fruit and a variety belonging to it.");
      requireCondition(Number.isSafeInteger(planting.trees) && planting.trees > 0, "Enter a positive whole number of trees.");
      const plantings = block.plantings ??= [];
      const existing = plantings.find(item => item.id === planting.id);
      requireCondition(!existing || (existing.commodityId === planting.commodityId && existing.varietyId === planting.varietyId),
        "Create a separate planting to record a different fruit or variety.");
      requireCondition(!plantings.some(item => item.id !== planting.id && item.varietyId === planting.varietyId),
        "This variety is already recorded in the orchard block.");
      if (existing) existing.trees = planting.trees;
      else plantings.push(planting);
      break;
    }
    case "start-cycle": {
      identifier(command.cycleId);
      const variety = findCatalogEntry(state.catalog ?? [], command.varietyId);
      requireCondition(state.plots?.some(item => item.id === command.plotId) && variety?.kind === "variety" && !variety.retired &&
        command.season.trim(), "Choose an active variety and a registered plot, and name the season.");
      const planting = state.plots?.find(item => item.id === command.plotId)?.plantings?.find(item => item.id === command.plantingId);
      requireCondition(!command.plantingId || planting?.varietyId === variety.id, "Choose a planting in this orchard block.");
      state.cycles ??= [];
      requireCondition(!state.cycles.some(item => item.id === command.cycleId || (item.plotId === command.plotId &&
        item.varietyId === variety.id && normalizeCatalogName(item.season) === normalizeCatalogName(command.season))),
      "This cycle code or plot, variety and season already exists.");
      state.cycles.push({ id: command.cycleId, plotId: command.plotId, varietyId: variety.id, varietyName: variety.name,
        season: command.season.trim(), stage: "planned", startedAt: command.at, ...(planting ? { planting: { ...planting } } : {}) });
      break;
    }
    case "report":
      requireCondition(plot?.length && command.notes.trim() && command.treatment.trim(), "Save the plot and enter observations and a treatment declaration.");
      requireCondition(command.notes.length <= 4000 && command.treatment.length <= 4000, "Keep each report field within 4,000 characters.");
      requireCondition(lastReport?.status !== "submitted", "Wait for the supervisor to review the submission.");
      if (command.cultivation) validateCultivation(command.cultivation);
      state.reports.push({ notes: command.notes.trim(), treatment: command.treatment.trim(), status: "draft", commandId: command.id,
        ...(command.cultivation ? { cultivation: command.cultivation } : {}), ...(cycleId ? { cycleId, plotRevision: plot.length } : {}) });
      break;
    case "submit":
      requireCondition(lastReport?.status === "draft", "Save a draft before submitting.");
      lastReport.status = "submitted";
      break;
    case "withdraw-report":
      requireCondition(lastReport && (lastReport.status === "draft" || lastReport.status === "changes-requested") && command.reason.trim(),
        "Choose an unfinished field report and enter a withdrawal reason.");
      lastReport.status = "withdrawn";
      lastReport.review = command.reason.trim();
      break;
    case "review":
      requireCondition(lastReport?.status === "submitted" && command.reason.trim(), "Review a submitted report and record a reason.");
      lastReport.status = command.approve ? "approved" : "changes-requested";
      lastReport.review = command.reason.trim();
      if (stage === "planned" && command.approve) updateStage("active");
      if (command.approve) state.shipments.filter(item => (item.state === "draft" || item.state === "ready") &&
        shipmentRoots(state, item).some(lot => lot.cycleId === cycleId)).forEach(item => {
        item.state = "draft";
        delete item.clearance;
        delete item.reason;
        delete item.assessment;
      });
      break;
    case "stage":
      requireCondition(activeReport?.status === "approved" && cropStages.indexOf(command.stage === "active" ? "cultivated" : command.stage) === cropStages.indexOf(stage === "active" ? "cultivated" : stage) + 1, "Approve the report and advance one stage at a time.");
      requireCondition(!command.observation?.measurements || validMeasurements(command.observation.measurements),
        "Enter field measurements within their stated units and ranges.");
      requireCondition(command.stage !== "harvested" || state.lots.some(lot => !lot.parents.length && lot.cycleId === cycleId), "Record at least one harvest pass.");
      if (cycle) {
        const observation = command.observation;
        requireCondition(observation && observation.evidence.trim() && /^\d{4}-\d{2}-\d{2}$/.test(observation.date) &&
          Number.isFinite(Date.parse(observation.date)) && new Date(observation.date).toISOString().slice(0, 10) === observation.date &&
          observation.date <= command.at.slice(0, 10) && (!cycle.observations?.length || cycle.observations.at(-1)!.date <= observation.date),
        "Record stage evidence and a valid observation date in timeline order.");
        cycle.observations ??= [];
        cycle.observations.push({ ...observation, stage: command.stage, recordedAt: command.at });
      }
      updateStage(command.stage);
      break;
    case "field-observation": {
      const observation = command.observation;
      requireCondition(cycle && operatorCropStage(stage) === "active", "Choose an active crop cycle.");
      requireCondition(observation.evidence.trim() && /^\d{4}-\d{2}-\d{2}$/.test(observation.date) &&
        Number.isFinite(Date.parse(observation.date)) && new Date(observation.date).toISOString().slice(0, 10) === observation.date &&
        observation.date <= command.at.slice(0, 10) &&
        (!observation.measurements || validMeasurements(observation.measurements)),
        "Enter a valid observation date, note and measurements.");
      (cycle.observations ??= []).push({ ...observation, stage: "active", recordedAt: command.at });
      break;
    }
    case "finish-harvest":
      requireCondition(operatorCropStage(stage) === "active", "Choose an active crop cycle.");
      requireCondition(state.lots.some(lot => !lot.parents.length && !lot.returnInput && lot.cycleId === cycleId),
        "Record at least one harvest pass.");
      updateStage("harvested");
      break;
    case "harvest":
      requireCondition(operatorCropStage(stage) === "active" && activeReport?.status === "approved" && plot?.length, "Record harvests during an active cycle with an approved field report.");
      if (cycle) requireCondition(activeReport.plotRevision === plot.length, "Approve a report for the current plot boundary before recording another harvest.");
      newLot(command.lot);
      amount(command.grams);
      requireCondition(/^\d{4}-\d{2}-\d{2}$/.test(command.date) && Number.isFinite(Date.parse(command.date)) &&
        new Date(command.date).toISOString().slice(0, 10) === command.date, "Enter a valid harvest date.");
      requireCondition(activeReport.cultivation?.applications.every(entry => entry.appliedOn <= command.date) ?? true,
        "Use a harvest date after the approved applications.");
      if (cycle) requireCondition(command.date <= command.at.slice(0, 10) &&
        (!cycle.observations?.some(item => item.stage === "harvesting" && item.date > command.date)), "Harvest date must follow the observed start of harvest.");
      state.lots.push({ id: command.lot, grams: command.grams, date: command.date, parents: [],
        plotRevision: plot.length, reportRevision: state.reports.indexOf(activeReport) + 1,
        ...(cycle ? { cycleId: cycle.id, plotId: cycle.plotId } : {}) });
      move(command.lot, "origin", "field", command.grams);
      break;
    case "amend-harvest-evidence": {
      const lot = state.lots.find(item => item.id === command.lot && item.parents.length === 0);
      const revision = activeReport ? state.reports.indexOf(activeReport) + 1 : 0;
      requireCondition(lot && activeReport?.status === "approved" && activeReport.cultivation &&
        revision > (lot.reportRevision ?? 0) && command.reason.trim(), "Select a harvest and a newer approved field report, and record a reason.");
      if (cycle) requireCondition(activeReport.plotRevision === lot.plotRevision, "The amended evidence must cover the original plot revision.");
      requireCondition(activeReport.cultivation.applications.every(entry => entry.appliedOn <= lot.date),
        "The revised report contains an application after this harvest.");
      lot.reportRevision = revision;
      for (const item of state.shipments) {
        if (item.state !== "draft" && item.state !== "ready") continue;
        if (!state.packages.some(box => item.boxes.includes(box.serial) && packageLineage(state, box).includes(lot.id))) continue;
        item.state = "draft";
        delete item.assessment;
        delete item.clearance;
        delete item.reason;
      }
      break;
    }
    case "pickup":
      existingLot(command.lot);
      amount(command.grams);
      if (command.transfer) {
        const { reference, destination, carrier } = command.transfer;
        identifier(reference);
        requireCondition(carrier.trim() && state.facilities?.some(item => item.id === destination && item.kind !== "collection"),
          "Choose a registered storage facility and identify the carrier.");
        state.transfers ??= [];
        requireCondition(!state.transfers.some(item => item.reference === reference), "This pickup reference already exists.");
        state.transfers.push({ ...command.transfer, lot: command.lot, grams: command.grams, dispatchedAt: command.at, accepted: 0, rejected: 0 });
      }
      move(command.lot, "field", "transit", command.grams);
      break;
    case "facility": {
      const facility = command.facility;
      identifier(facility.id);
      requireCondition(facility.name.trim() && facility.name.length <= 160, "Enter a facility name.");
      if (facility.position) requireCondition(facility.position.length === 2 && facility.position.every(Number.isFinite) &&
        Math.abs(facility.position[0]) <= 180 && Math.abs(facility.position[1]) <= 90, "Enter valid facility coordinates.");
      state.facilities ??= [];
      requireCondition(!state.facilities.some(item => item.id === facility.id), "Facility code is already in use.");
      state.facilities.push(facility);
      break;
    }
    case "storage-bin":
      identifier(command.bin.id);
      requireCondition(command.bin.name.trim() && state.facilities?.some(item => item.id === command.bin.facility && item.kind !== "collection"), "Choose a storage facility and enter a bin name.");
      state.bins ??= [];
      requireCondition(!state.bins.some(bin => bin.id === command.bin.id), "Storage bin code is already in use.");
      state.bins.push(command.bin);
      break;
    case "receipt": {
      existingLot(command.lot);
      if (command.receiptRef) {
        identifier(command.receiptRef);
        state.receiptRefs ??= [];
        requireCondition(!state.receiptRefs.includes(command.receiptRef), "This receipt line has already been posted.");
        state.receiptRefs.push(command.receiptRef);
      }
      amount(command.accepted, true);
      amount(command.rejected, true);
      const total = command.accepted + command.rejected;
      amount(total);
      const putaway = storage(command.storage);
      const lotTransfers = (state.transfers ?? []).filter(item => item.lot === command.lot);
      if (command.transferRef) {
        const transfer = lotTransfers.find(item => item.reference === command.transferRef);
        requireCondition(transfer && total <= transferOutstanding(transfer), "Receipt exceeds the outstanding weight of this transfer.");
        requireCondition(state.bins?.some(bin => `bin-${bin.id}` === putaway && bin.facility === transfer.destination),
          "Choose a receiving bin at the transfer's destination facility.");
        transfer.accepted += command.accepted;
        transfer.rejected += command.rejected;
      } else {
        const tracked = lotTransfers.reduce((sum, item) => sum + transferOutstanding(item), 0);
        requireCondition(total <= balance(state, command.lot, "transit") - tracked,
          tracked > 0 ? "Choose the transfer reference for this receipt." : "The source has insufficient stock.");
      }
      move(command.lot, "transit", putaway, command.accepted);
      move(command.lot, "transit", "rejected", command.rejected);
      break;
    }
    case "close-transfer": {
      const transfer = state.transfers?.find(item => item.reference === command.transferRef);
      requireCondition(transfer && !transfer.shortage && command.reason.trim(), "Choose a pending transfer and describe the shortage.");
      amount(command.outstandingGrams);
      requireCondition(command.outstandingGrams === transferOutstanding(transfer),
        "The outstanding weight changed. Review the transfer again before closing it.");
      move(transfer.lot, "transit", "transit-shortage", command.outstandingGrams, { reason: command.reason.trim() });
      transfer.shortage = { grams: command.outstandingGrams, reason: command.reason.trim(), at: command.at };
      break;
    }
    case "relocate": {
      existingLot(command.lot);
      amount(command.grams);
      const from = storage(command.from);
      const to = storage(command.to);
      requireCondition(from !== to && command.reason.trim(), "Enter two different locations and a movement reason.");
      move(command.lot, from, to, command.grams, { reversible: true, reason: command.reason.trim() });
      break;
    }
    case "reverse-move": {
      const original = state.movements.find(movement => movement.id === command.movement);
      requireCondition(original?.reversible && !state.movements.some(movement => movement.reverses === original.id) &&
        command.reason.trim(), "Select an unreversed relocation and enter a reason.");
      move(original.lot, original.to, original.from, original.grams, { reverses: original.id, reason: command.reason.trim() });
      break;
    }
    case "record-count": {
      identifier(command.reference);
      existingLot(command.lot);
      amount(command.observed, true);
      const location = storage(command.location);
      requireCondition(command.evidence.trim(), "Enter the count sheet or inspection reference.");
      const lot = state.lots.find(item => item.id === command.lot)!;
      requireCondition(!lot.returnInput && !lot.pendingStorage && lot.quality?.decision !== "hold", "Count corrections apply to available storage.");
      state.stockCounts ??= [];
      requireCondition(!state.stockCounts.some(item => item.reference === command.reference), "This count reference already exists.");
      const lastMovement = lastStockMovement(state, lot.id, location);
      state.stockCounts.push({
        reference: command.reference, lot: lot.id, location, expected: balance(state, lot.id, location),
        observed: command.observed, evidence: command.evidence.trim(), recordedAt: command.at, commandId: command.id,
        status: "pending", ...(lastMovement ? { lastMovement } : {}),
      });
      break;
    }
    case "review-count": {
      const count = state.stockCounts?.find(item => item.reference === command.reference);
      requireCondition(count?.status === "pending" && command.reason.trim() && ["approve", "reject"].includes(command.decision),
        "Choose a pending count and enter your review reason.");
      if (command.decision === "approve") {
        requireCondition(lastStockMovement(state, count.lot, count.location) === count.lastMovement,
          "Stock changed after this count. Reject the old count and submit a new one.");
        const difference = count.observed - count.expected;
        const detail = { reason: `Count ${count.reference}: ${command.reason.trim()}` };
        if (difference > 0) move(count.lot, "count-gain", count.location, difference, detail);
        if (difference < 0) move(count.lot, count.location, "count-loss", -difference, detail);
      }
      count.status = command.decision === "approve" ? "approved" : "rejected";
      count.reviewReason = command.reason.trim();
      count.reviewedAt = command.at;
      break;
    }
    case "catalog-add": {
      const entry = command.entry;
      identifier(entry.id);
      requireCondition(catalogKinds.includes(entry.kind) && entry.name.trim() && entry.source.trim() &&
        !entry.retired && !entry.mergedInto, "Enter an active catalog record, kind and source.");
      const names = [entry.name, ...entry.aliases].map(normalizeCatalogName);
      requireCondition(names.every(Boolean) && names.length === new Set(names).size, "Catalog names and aliases must be distinct.");
      state.catalog ??= [];
      requireCondition(!state.catalog.some(item => item.id === entry.id || (item.kind === entry.kind && !item.retired &&
        [item.name, ...item.aliases].map(normalizeCatalogName).some(name => names.includes(name)))), "A catalog code or name is already in use.");
      if (entry.kind === "processing-template") {
        requireCondition(entry.steps?.length && new Set(entry.steps.map(step => step.code)).size === entry.steps.length, "A template needs distinct processing steps.");
        for (const step of entry.steps) {
          identifier(step.code);
          requireCondition(step.name.trim(), "Name every template step.");
        }
      } else requireCondition(!entry.steps, "Only processing templates have steps.");
      if (entry.commodityId) {
        requireCondition(entry.kind === "variety" && state.catalog.some(item =>
          item.id === entry.commodityId && item.kind === "commodity" && !item.retired),
          "Link a variety to an active fruit type.");
      }
      state.catalog.push(entry);
      break;
    }
    case "catalog-link-variety": {
      const variety = state.catalog?.find(item => item.id === command.entryId);
      const commodity = state.catalog?.find(item => item.id === command.commodityId);
      requireCondition(variety?.kind === "variety" && !variety.retired && !variety.commodityId &&
        commodity?.kind === "commodity" && !commodity.retired, "Choose an unlinked variety and an active fruit type.");
      variety.commodityId = commodity.id;
      break;
    }
    case "catalog-retire":
    case "catalog-merge": {
      const entry = state.catalog?.find(item => item.id === command.entryId);
      requireCondition(entry && !entry.retired && command.reason.trim(), "Choose an active catalog record and enter a reason.");
      if (command.type === "catalog-merge") {
        const target = state.catalog?.find(item => item.id === command.targetId);
        requireCondition(target && !target.retired && target.id !== entry.id && target.kind === entry.kind &&
          entry.kind !== "processing-template", "Merge two distinct active records of the same kind. Retire template versions individually.");
        const names = new Map([target.name, ...target.aliases, entry.name, ...entry.aliases].map(value => [normalizeCatalogName(value), value]));
        names.delete(normalizeCatalogName(target.name));
        target.aliases = [...names.values()];
        entry.mergedInto = target.id;
      }
      entry.retired = true;
      break;
    }
    case "start-run": {
      identifier(command.run);
      const template = state.catalog?.find(item => item.id === command.templateId);
      requireCondition(template?.kind === "processing-template" && !template.retired && template.steps?.length && command.line.trim(),
        "Choose an active processing template and enter the processing line.");
      if (command.sourceLot) {
        existingLot(command.sourceLot);
        requireCondition(!isRecalled(command.sourceLot) && storageLocations(state).some(location =>
          balance(state, command.sourceLot!, location) > 0), "Choose a source batch with available stock.");
      }
      state.runs ??= [];
      requireCondition(!run, "Processing run code is already in use.");
      state.runs.push({ id: command.run, templateId: template.id, templateName: template.name, templateSource: template.source,
        steps: template.steps.map(step => ({ ...step })), line: command.line.trim(), startedAt: command.at, records: [], ...(command.sourceLot ? { sourceLot: command.sourceLot } : {}) });
      break;
    }
    case "run-step": {
      requireCondition(run && !run.doneAt && command.evidence.trim(), "Choose an active run and record the step evidence.");
      const nextStep = run.steps[run.records.length];
      requireCondition(nextStep?.code === command.step && (command.result === "done" || (command.result === "skipped" && nextStep.optional)),
        "Record the next step in order. Only optional steps may be skipped.");
      run.records.push({ code: command.step, result: command.result, evidence: command.evidence.trim(), at: command.at });
      break;
    }
    case "process": {
      if (command.run) requireCondition(run && !run.doneAt && run.records.length === run.steps.length, "Record every step of the active run before finalizing.");
      requireCondition(!run?.sourceLot || command.inputs.some(input => input.lot === run.sourceLot), "Include the source batch selected for this run.");
      requireCondition(command.inputs.length && command.outputs.length && command.note.trim(), "Record inputs, graded outputs and processing notes.");
      amount(command.loss, true);
      let inputWeight = 0, outputWeight = command.loss;
      for (const input of command.inputs) {
        existingLot(input.lot);
        requireCondition(!isRecalled(input.lot), "A recalled lot cannot be used as a processing input.");
        requireCondition(state.lots.find(lot => lot.id === input.lot)?.quality?.decision !== "hold",
          "A lot on quality hold cannot be used as an input to this run.");
        amount(input.grams);
        const source = input.storage === "return-rework" && run ? "return-rework" : storage(input.storage);
        move(input.lot, source, "processing", input.grams);
        inputWeight += input.grams;
      }
      for (const output of command.outputs) {
        newLot(output.lot);
        amount(output.grams);
        requireCondition(output.grade.trim(), "Record the output grade.");
        outputWeight += output.grams;
        const destination = storage(output.storage);
        state.lots.push({ id: output.lot, grams: output.grams, date: command.at, parents: [...new Set(command.inputs.map(input => input.lot))],
          grade: output.grade, ...(run ? { runId: run.id, pendingStorage: destination } : {}) });
        move(output.lot, "origin", run ? "quality-hold" : destination, output.grams);
      }
      requireCondition(inputWeight === outputWeight, "Processing input must equal outputs plus documented loss.");
      if (run) {
        run.doneAt = command.at;
        run.inputs = command.inputs;
        run.outputs = command.outputs;
        run.loss = command.loss;
        run.note = command.note.trim();
      }
      break;
    }
    case "review-quality": {
      const lot = state.lots.find(item => item.id === command.lot && item.parents.length > 0);
      const review = command.review;
      requireCondition(!review.measurements || validMeasurements(review.measurements, qualityMeasurements),
        "Enter quality measurements within their stated units and ranges.");
      requireCondition(lot && !lot.returnInput && lot.quality?.decision !== "pass" && review.reference.trim() && review.notes.trim() &&
        ["hold", "pass"].includes(review.decision), "Select a processed lot awaiting quality review and enter the inspection evidence.");
      if (review.model) requireCondition(review.model.name.trim() && review.model.version.trim() && review.model.evidenceRef.trim() &&
        Number.isFinite(review.model.confidencePercent) && review.model.confidencePercent >= 0 && review.model.confidencePercent <= 100,
      "Record the model name, version, evidence reference and confidence from zero to 100.");
      if (review.decision === "pass" && lot.pendingStorage) {
        move(lot.id, "quality-hold", lot.pendingStorage, lot.grams);
        delete lot.pendingStorage;
      }
      lot.quality = { ...review, at: command.at };
      break;
    }
    case "pack":
    case "pack-mixed": {
      identifier(command.serial);
      requireCondition(!state.packages.some(box => box.serial === command.serial), "Package serial already exists.");
      const contents = command.type === "pack-mixed" ? command.contents : [{ lot: command.lot, grams: command.grams, storage: command.storage }];
      requireCondition(contents.length > 0 && new Set(contents.map(item => item.lot)).size === contents.length, "Enter each processed lot once per package.");
      if (command.packing) {
        const packaging = findCatalogEntry(state.catalog ?? [], command.packing.packagingCode);
        requireCondition(packaging?.kind === "packaging" && !packaging.retired && command.packing.labelRevision.trim() &&
          command.packing.storageInstructions.trim(), "Choose active packaging and record label and storage details.");
        const bestBefore = command.packing.bestBefore;
        if (bestBefore) requireCondition(/^\d{4}-\d{2}-\d{2}$/.test(bestBefore) && Number.isFinite(Date.parse(bestBefore)) &&
          new Date(bestBefore).toISOString().slice(0, 10) === bestBefore && bestBefore >= command.at.slice(0, 10),
        "Enter a valid best-before date on or after packing.");
      }
      const total = contents.reduce((sum, item) => sum + item.grams, 0);
      amount(total);
      for (const item of contents) {
        requireCondition(!isRecalled(item.lot), "A recalled lot cannot be packed.");
        const lot = state.lots.find(lot => lot.id === item.lot);
        requireCondition(lot?.parents.length && !lot.returnInput, "Select a processed lot.");
        requireCondition(lot.quality?.decision !== "hold" && (!lot.runId || lot.quality?.decision === "pass"), "Quality review must release the lot before packing.");
        amount(item.grams);
        move(item.lot, storage(item.storage), "packed", item.grams);
      }
      state.packages.push({ serial: command.serial, lot: contents[0].lot, grams: total, recalled: false,
        ...(command.type === "pack-mixed" ? { contents } : {}),
        ...(command.packing ? { packing: { ...command.packing, packedAt: command.at } } : {}) });
      break;
    }
    case "shipment":
      identifier(command.shipment);
      requireCondition(!shipment && command.destination.trim() && command.boxes.length &&
        new Set(command.boxes).size === command.boxes.length, "Enter a unique consignment, destination and package list.");
      requireCondition(command.boxes.every(serial => state.packages.some(box => box.serial === serial && !box.recalled && !box.returnedAt) &&
        !assignedShipment(state, serial)), "Packages must exist, be eligible and be unallocated.");
      if (command.shipping) validateShipping(command.shipping);
      state.shipments.push({ id: command.shipment, destination: command.destination.trim(), boxes: command.boxes, state: "draft", documents: [], ...(command.shipping ? { shipping: command.shipping } : {}) });
      break;
    case "shipping-details":
      requireCondition(shipment && (shipment.state === "draft" || shipment.state === "ready"), "Shipping details can be changed before dispatch.");
      validateShipping(command.shipping);
      shipment.shipping = command.shipping;
      shipment.state = "draft";
      delete shipment.assessment;
      delete shipment.clearance;
      delete shipment.reason;
      break;
    case "shipment-document":
    case "withdraw-shipment-document": {
      requireCondition(shipment && (shipment.state === "draft" || shipment.state === "ready"), "Manage documents before dispatch.");
      const documents = shipment.documents ?? [];
      if (command.type === "shipment-document") {
        const document = command.document;
        identifier(document.code);
        const validDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) &&
          new Date(date).toISOString().slice(0, 10) === date;
        requireCondition(document.reference.trim() && document.issuer.trim() && validDate(document.issuedOn) &&
          document.issuedOn <= command.at.slice(0, 10) &&
          (!document.expiresOn || (validDate(document.expiresOn) && document.expiresOn >= document.issuedOn)), "Enter a valid reference, issuer and document dates.");
        shipment.documents = [...documents.filter(item => item.code !== document.code), document];
      } else {
        requireCondition(documents.some(item => item.code === command.code) && command.reason.trim(), "Choose a registered document and record a withdrawal reason.");
        shipment.documents = documents.filter(item => item.code !== command.code);
      }
      shipment.state = "draft";
      delete shipment.assessment;
      delete shipment.clearance;
      delete shipment.reason;
      break;
    }
    case "cancel-shipment":
      requireCondition(shipment && (shipment.state === "draft" || shipment.state === "ready") && command.reason.trim(), "Cancel an unshipped consignment with an explanation.");
      shipment.state = "cancelled";
      shipment.cancellationReason = command.reason.trim();
      break;
    case "return-packages": {
      requireCondition(shipment && (shipment.state === "dispatched" || shipment.state === "delivered") && command.reason.trim() &&
        command.boxes.length && new Set(command.boxes).size === command.boxes.length, "Choose packages from a dispatched consignment and record a return reason.");
      for (const serial of command.boxes) {
        const box = state.packages.find(item => item.serial === serial && shipment.boxes.includes(item.serial));
        requireCondition(box && !box.returnedAt, "Return only packages from this consignment that have not been returned.");
        for (const item of packageContents(box)) move(item.lot, "dispatched", "return-quarantine", item.grams, { reason: command.reason.trim() });
        box.returnedAt = command.at;
      }
      if (shipment.boxes.every(serial => state.packages.some(box => box.serial === serial && box.returnedAt))) shipment.state = "returned";
      break;
    }
    case "review-return": {
      const box = state.packages.find(item => item.serial === command.serial);
      requireCondition(box?.returnedAt && !box.returnDisposition && command.evidence.trim() &&
        ["discard", "rework"].includes(command.disposition.decision),
        "Choose an unreviewed returned package and record the inspection evidence.");
      const action = command.disposition;
      const contents = packageContents(box);
      if (action.decision === "rework") {
        requireCondition(!box.recalled && !contents.some(item => isRecalled(item.lot)), "Recalled packages require discard.");
        newLot(action.lot);
        for (const item of contents) move(item.lot, "return-quarantine", "return-rework-consumed", item.grams);
        state.lots.push({ id: action.lot, parents: contents.map(item => item.lot), grams: box.grams, date: command.at, returnInput: true });
        move(action.lot, "origin", "return-rework", box.grams);
      } else for (const item of contents) move(item.lot, "return-quarantine", "return-discarded", item.grams);
      box.returnDisposition = { decision: action.decision, evidence: command.evidence.trim(), at: command.at,
        ...(action.decision === "rework" ? { reworkLot: action.lot } : {}) };
      break;
    }
    case "evaluate": {
      requireCondition(shipment?.state === "draft", "Evaluate a draft consignment.");
      const date = command.at.slice(0, 10);
      const shippedLots = [...new Set(state.packages.filter(box => shipment.boxes.includes(box.serial)).flatMap(box => packageContents(box).map(item => item.lot)))];
      const roots = new Set(shippedLots.flatMap(lot => ancestors(state, lot)));
      const clearance = evaluateClearance(demoRules, {
        market: "DEMO", commodity: "dates", fallbackMarkets: [], assessmentDate: date, entryDate: date,
        harvests: state.lots.filter(lot => roots.has(lot.id) && !lot.parents.length).map(lot => ({
          lot: lot.id, origin: "DEMO", harvestedOn: lot.date, declaration: currentFieldReport(state, lot.cycleId)?.status === "approved" ? "complete" : "missing", applications: [],
        })),
        shippedLots,
        samples: command.evidence === "missing" ? [] : shippedLots.map(lot => ({
          lot, substance: "DEMO-ANALYTE", residueDefinition: "DEMO-ANALYTE", source: "Synthetic sample",
          representative: true, sampledOn: date,
          result: { kind: "measured", microgramsPerKg: command.evidence === "violation" ? 101 : 50 },
        })),
        requiredDocuments: [],
      });
      shipment.clearance = clearance.resolution;
      shipment.reason = clearance.findings.map(item => item.code === "MRL_EXCEEDED" ? "MRL exceeded" : item.code.toLowerCase().replaceAll("_", " ")).join(", ");
      break;
    }
    case "assess":
      requireCondition(shipment && (shipment.state === "draft" || shipment.state === "ready"), "Assess an active consignment before dispatch.");
      shipment.state = "draft";
      shipment.clearance = command.decision.resolution;
      shipment.reason = command.decision.findings.map(item => item.code === "MRL_EXCEEDED" ? "MRL exceeded" : item.code.toLowerCase().replaceAll("_", " ")).join(", ");
      shipment.assessment = { ...command.decision, entryDate: command.evidence.entryDate };
      break;
    case "release":
    case "dispatch":
    case "deliver": {
      const required = { release: "draft", dispatch: "ready", deliver: "dispatched" } as const;
      requireCondition(shipment?.state === required[command.type], "This command is unavailable at the current consignment stage.");
      if (command.type !== "deliver") requireCondition(shipment.clearance === "pass" &&
        shipmentRoots(state, shipment).every(lot => currentFieldReport(state, lot.cycleId)?.status === "approved") &&
        shipment.boxes.every(serial => state.packages.some(box => box.serial === serial && !box.recalled && !box.returnedAt)), "Release requires a current passing clearance and eligible packages.");
      shipment.state = { release: "ready", dispatch: "dispatched", deliver: "delivered" }[command.type] as Shipment["state"];
      if (command.type === "deliver" && command.reference) shipment.deliveryRef = command.reference;
      if (command.type === "dispatch") for (const box of state.packages.filter(box => shipment.boxes.includes(box.serial))) {
        for (const item of packageContents(box)) move(item.lot, "packed", "dispatched", item.grams);
      }
      break;
    }
    case "recall":
      existingLot(command.lot);
      state.recalledLots ??= [];
      if (!state.recalledLots.includes(command.lot)) state.recalledLots.push(command.lot);
      state.packages.filter(box => packageLineage(state, box).includes(command.lot)).forEach(box => { box.recalled = true; });
      break;
    case "revoke-label":
      requireCondition(command.scope === "consignment" ? state.shipments.some(item => item.id === command.serial) :
        state.packages.some(box => box.serial === command.serial), "Choose an existing label target.");
      break;
    case "replace-label": {
      if (command.scope === "consignment") {
        requireCondition(command.reason.trim() && state.shipments.some(item => item.id === command.serial &&
          ["ready", "dispatched", "delivered"].includes(item.state) && item.boxes.every(serial =>
            state.packages.some(box => box.serial === serial && !box.recalled && !box.returnedAt))),
        "Choose an eligible released consignment and enter a replacement reason.");
        break;
      }
      const box = state.packages.find(item => item.serial === command.serial);
      const active = assignedShipment(state, command.serial);
      requireCondition(box && !box.recalled && !box.returnedAt && active && ["ready", "dispatched", "delivered"].includes(active.state) &&
        command.reason.trim(), "Choose an eligible released package and enter a label replacement reason.");
      break;
    }
  }
  state.events.push(command);
  return state;
}
