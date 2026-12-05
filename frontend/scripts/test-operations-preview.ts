import assert from "node:assert/strict";
import { evaluateClearance, type Evidence, type RuleSet } from "../src/lib/operations/compliance";
import { canOperate, type OperationActor } from "../src/lib/operations/permissions";
import { findCatalogEntry, searchCatalog } from "../src/lib/operations/catalog";
import { demoBoundaries, exampleOperations, replayOperations, type OperationInput } from "../src/lib/operations/demo";
import { ancestors, applyCommand, assignedShipment, balance, initialWorkflow, overlappingPlots, reconcileLot, toGrams, validateBoundary, type Boundary, type Command } from "../src/lib/operations/workflow";
import { exampleFence } from "../src/lib/operations/geofencing-browser";
import { liveSupplyRecords, previewSupplyRecords } from "../src/lib/operations/supply-view";

const at = "2026-12-02T08:00:00.000Z";
function command(input: OperationInput, id = "new-command"): Command {
  return { ...input, id, at } as Command;
}

const example = exampleOperations();
const complete = replayOperations(example);
const previewSummary = previewSupplyRecords(exampleFence());
assert.equal(previewSummary.length, 1);
assert.equal(previewSummary[0].stockGrams, 0);
assert.equal(previewSummary[0].grade, undefined);
const stockedPreview = exampleFence();
stockedPreview.crops[0].stage = "inventory";
stockedPreview.crops[0].harvest = { grams: 12_000, at };
assert.equal(previewSupplyRecords(stockedPreview)[0].stockGrams, 12_000);
const liveSummary = liveSupplyRecords(complete);
assert.equal(liveSummary.length, complete.lots.filter(lot => !lot.returnInput).length);
assert(liveSummary.every(record => record.stockGrams >= 0));
assert(liveSummary.every(record => !record.fruit && !record.variety));
assert(!liveSummary.some(record => record.id === "APP-A"));
const firstLiveLot = complete.lots.find(lot => !lot.returnInput)!;
const recalledSummary = liveSupplyRecords({ ...complete, recalledLots: [firstLiveLot.id] });
assert.equal(recalledSummary.find(record => record.id === firstLiveLot.id)?.stage, "recalled");
assert.equal(recalledSummary.find(record => record.id === firstLiveLot.id)?.attention, true);
const firstReceipt = example.findIndex(item => item.type === "receipt");
const afterPartial = replayOperations(example.slice(0, firstReceipt + 1));
assert.equal(balance(afterPartial, "field-ajwa-01", "transit"), 10_000);
assert.equal(balance(afterPartial, "field-ajwa-01", "warehouse"), 40_000);
assert.equal(applyCommand(afterPartial, example[firstReceipt]), afterPartial);
assert.throws(() => applyCommand(afterPartial, { ...example[firstReceipt], at }), /already used/);
assert.throws(() => applyCommand(afterPartial, command({ type: "receipt", lot: "field-ajwa-01", accepted: 5000, rejected: 6000 })), /insufficient stock/);
assert.equal(balance(afterPartial, "field-ajwa-01", "warehouse"), 40_000);

const beforeProcess = replayOperations(example.slice(0, example.findIndex(item => item.type === "process")));
assert.throws(() => applyCommand(beforeProcess, command({
  type: "process",
  inputs: [{ lot: "field-ajwa-01", grams: 48_000 }],
  outputs: [{ lot: "bad-output", grams: 47_000, grade: "Premium" }],
  loss: 0,
  note: "Grading",
})), /input must equal outputs/);
assert.equal(balance(beforeProcess, "field-ajwa-01", "warehouse"), 48_000);
assert.equal(balance(beforeProcess, "field-ajwa-02", "warehouse"), 10_000);
assert.equal(balance(complete, "packed-ajwa-01", "warehouse"), 48_000);
assert.deepEqual(ancestors(complete, "packed-ajwa-01").sort(), ["field-ajwa-01", "field-ajwa-02", "packed-ajwa-01"]);
assert.throws(() => applyCommand(complete, command({ type: "release", shipment: "demo-held" })), /current passing clearance/);
const blocked = applyCommand(complete, command({ type: "evaluate", shipment: "demo-held", evidence: "violation" }));
assert.equal(blocked.shipments.find(item => item.id === "demo-held")?.clearance, "blocked");
assert.match(blocked.shipments.find(item => item.id === "demo-held")?.reason ?? "", /MRL exceeded/);
const dispatched = applyCommand(complete, command({ type: "dispatch", shipment: "demo-ready" }));
assert.equal(balance(dispatched, "packed-ajwa-01", "dispatched"), 2_000);
assert.throws(() => applyCommand(dispatched, command({ type: "dispatch", shipment: "demo-ready" }, "new-retry")), /unavailable/);
const recalled = applyCommand(complete, command({ type: "recall", lot: "field-ajwa-02" }));
assert.ok(recalled.packages.every(box => box.recalled));
assert.throws(() => applyCommand(recalled, command({ type: "dispatch", shipment: "demo-ready" }, "attempt-after-recall")), /eligible packages/);

assert.equal(toGrams("10.025"), 10025);
assert.throws(() => toGrams("1.0001"), /three decimal places/);
assert.throws(() => applyCommand(initialWorkflow(), command({ type: "boundary", site: "plot", boundary: demoBoundaries.plot })), /within a saved farm/);
const selfIntersecting: Boundary = { type: "Polygon", coordinates: [[[0, 0], [4, 4], [0, 3], [3, 0], [0, 0]]] };
assert.throws(() => validateBoundary(selfIntersecting), /must not cross/);
const farm = applyCommand(initialWorkflow(), command({ type: "boundary", site: "farm", boundary: demoBoundaries.farm }));
const outside: Boundary = { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] };
assert.throws(() => applyCommand(farm, command({ type: "boundary", site: "plot", boundary: outside }, "outside")), /within a saved farm/);
console.log("PASS: boundary validation, partial receipts, replay, atomic stock checks, mass balance, holds, dispatch, ancestry and recalls.");

const rules: RuleSet = {
  version: "fixture", reviewed: true, reviewBy: "2026-12-31",
  coverage: [{ market: "market", commodity: "dates", from: "2026-01-01", requiredSubstances: [] }],
  origin: [{ id: "use", jurisdiction: "origin", commodity: "dates", substance: "demo", from: "2026-01-01",
    status: "restricted", preHarvestDays: 7, source: "Test origin rules" }],
  destination: [{ id: "limit", jurisdiction: "market", commodity: "dates", substance: "demo", from: "2026-01-01",
    source: "Test market rules", rule: { kind: "limit", maxMicrogramsPerKg: 10, residueDefinition: "demo residue" } }],
  pic: [],
};
const evidence: Evidence = {
  market: "market", fallbackMarkets: [], commodity: "dates", assessmentDate: "2026-11-19", entryDate: "2026-11-20",
  harvests: [{ lot: "raw-1", origin: "origin", harvestedOn: "2026-11-18", declaration: "complete",
    applications: [{ substance: "demo", appliedOn: "2026-11-11", restrictionsVerified: true }] }],
  shippedLots: ["packed-1"], requiredDocuments: [{ code: "lab", evidence: "synthetic lab report" }],
  samples: [{ lot: "packed-1", substance: "demo", residueDefinition: "demo residue", source: "Test sample",
    representative: true, sampledOn: "2026-11-19", result: { kind: "below-loq", loqMicrogramsPerKg: 10 } }],
};
assert.equal(evaluateClearance(rules, evidence).resolution, "pass");
assert.equal(evaluateClearance(rules, { ...evidence, samples: [{ ...evidence.samples[0], result: { kind: "below-loq", loqMicrogramsPerKg: 11 } }] }).resolution, "hold");
assert.equal(evaluateClearance(rules, { ...evidence, samples: [{ ...evidence.samples[0], result: { kind: "measured", microgramsPerKg: 11 } }] }).resolution, "blocked");
assert.equal(evaluateClearance({ ...rules, coverage: [] }, evidence).resolution, "hold");
assert.equal(evaluateClearance({ ...rules, reviewBy: "2026-11-19" }, evidence).resolution, "hold");
assert.equal(evaluateClearance(rules, { ...evidence, requiredDocuments: [{ code: "lab" }] }).resolution, "hold");
assert.equal(evaluateClearance(rules, { ...evidence, shippedLots: ["packed-1", "packed-2"] }).resolution, "hold");
assert.equal(evaluateClearance(rules, { ...evidence, harvests: [{ ...evidence.harvests[0], harvestedOn: "2026-11-17" }] }).resolution, "blocked");
assert.equal(evaluateClearance({ ...rules, pic: [{ jurisdiction: "market", substance: "demo", from: "2026-01-01",
  decision: "review-required", source: "Test PIC notice" }] }, evidence).resolution, "hold");
console.log("PASS: rule coverage and expiry, applicable restrictions, PIC review, sample scope, LOQ, MRL and missing documents.");

const farmer: OperationActor = { userId: "user-1", assignments: [{ siteId: "farm-1", role: "farmer" }] };
assert.equal(canOperate(farmer, "submit", ["farm-1"]), true);
assert.equal(canOperate(farmer, "review", ["farm-1"]), false);
assert.equal(canOperate(farmer, "report", ["farm-1", "farm-2"]), false);
assert.equal(canOperate(farmer, "read", []), false);
console.log("PASS: operational roles deny disallowed actions and cross-site requests.");

const relocate = command({ type: "relocate", lot: "packed-ajwa-01", from: "warehouse", to: "bin-demo-dry", grams: 12_000, reason: "Putaway" }, "test-relocation");
const moved = applyCommand(complete, relocate);
const movement = moved.movements.at(-1)!;
assert.equal(balance(moved, "packed-ajwa-01", "bin-demo-dry"), 12_000);
assert.equal(balance(moved, "packed-ajwa-01", "warehouse"), 36_000);
const reverse = command({ type: "reverse-move", movement: movement.id, reason: "Incorrect bin" }, "test-reversal");
const corrected = applyCommand(moved, reverse);
assert.equal(corrected.movements.at(-1)?.reverses, movement.id);
assert.equal(balance(corrected, "packed-ajwa-01", "warehouse"), 48_000);
assert.throws(() => applyCommand(corrected, { ...reverse, id: "duplicate-reversal" }), /unreversed relocation/);
assert.throws(() => applyCommand(moved, command({ type: "relocate", lot: "packed-ajwa-01", from: "warehouse", to: "bin-missing", grams: 1, reason: "Invalid" })), /registered storage/);
assert.deepEqual(reconcileLot(corrected, corrected.lots.find(lot => lot.id === "packed-ajwa-01")!), { recorded: 52_000, difference: 0, negativeLocations: [] });

const canceled = applyCommand(complete, command({ type: "cancel-shipment", shipment: "demo-held", reason: "Order withdrawn" }, "cancel-old"));
assert.equal(assignedShipment(canceled, "demo-box-01"), undefined);
const newBooking = applyCommand(canceled, command({
  type: "shipment", shipment: "new-booking", destination: "Synthetic replacement", boxes: ["demo-box-01"],
}, "replacement-booking"));
assert.equal(assignedShipment(newBooking, "demo-box-01")?.id, "new-booking");
assert.throws(() => applyCommand(dispatched, command({ type: "cancel-shipment", shipment: "demo-ready", reason: "Too late" }, "cancel-after-dispatch")), /unshipped consignment/);
assert.throws(() => applyCommand(dispatched, command({ type: "return-packages", shipment: "demo-ready", boxes: ["demo-box-01", "demo-box-02"], reason: "Wrong package" }, "invalid-return")), /from this consignment/);
const returned = applyCommand(dispatched, command({ type: "return-packages", shipment: "demo-ready", boxes: ["demo-box-02"], reason: "Damage" }, "valid-return"));
assert.equal(returned.shipments.find(item => item.id === "demo-ready")?.state, "returned");
assert.equal(balance(returned, "packed-ajwa-01", "return-quarantine"), 2000);
assert.equal(balance(returned, "packed-ajwa-01", "warehouse"), 48000);
console.log("PASS: storage bins, movement reversals, stock reconciliation, cancellation and quarantined returns.");
const correctedField = applyCommand(complete, command({ type: "report", notes: "Field correction", treatment: "Add missed record", cultivation: {
  origin: "test-origin", declaration: "recorded", applications: [{
    substance: "test-substance", product: "test-product", appliedOn: "2026-11-01", purpose: "Documentation check",
    quantityAndUnit: "Recorded amount", recordRef: "test-record",
  }],
} }, "corrected-field"));
const submittedField = applyCommand(correctedField, command({ type: "submit" }, "field-submit"));
const approvedField = applyCommand(submittedField, command({ type: "review", approve: true, reason: "Reviewed source record" }, "field-approval"));
assert.equal(approvedField.shipments.find(item => item.id === "demo-ready")?.state, "draft");
assert.equal(approvedField.lots.find(item => item.id === "field-ajwa-01")?.reportRevision, 1);
const amendedField = applyCommand(approvedField, command({ type: "amend-harvest-evidence", lot: "field-ajwa-01", reason: "Attach corrected field record" }, "field-amend"));
assert.equal(amendedField.lots.find(item => item.id === "field-ajwa-01")?.reportRevision, 2);
assert.equal(amendedField.lots.find(item => item.id === "field-ajwa-02")?.reportRevision, 1);
console.log("PASS: harvests remain linked to the approved field revision until an explicit audited amendment.");

const templateEntry = example.find(item => item.type === "catalog-add" && item.entry.kind === "processing-template")!;
const opened = replayOperations(example.slice(0, example.findIndex(item => item.type === "run-step")));
assert.throws(() => applyCommand(opened, command({ type: "run-step", run: "run-01", step: "sort", result: "done", evidence: "Wrong order" })), /next step in order/);
assert.throws(() => applyCommand(opened, command({ type: "run-step", run: "run-01", step: "intake", result: "skipped", evidence: "Required" })), /optional steps/);
const finalization = example.find(item => item.type === "process")!;
assert.throws(() => applyCommand(opened, finalization), /every step/);
const retiredTemplate = applyCommand(opened, command({ type: "catalog-retire", entryId: "dates-sop-v1", reason: "New version" }, "retire-template"));
assert.equal(retiredTemplate.runs?.[0].steps.length, 3);
assert.throws(() => applyCommand(retiredTemplate, command({ type: "start-run", run: "run-02", templateId: "dates-sop-v1", line: "Line 2" })), /active processing template/);
const gating = replayOperations(example.slice(0, example.findIndex(item => item.type === "review-quality")));
assert.equal(balance(gating, "packed-ajwa-01", "quality-hold"), 52_000);
assert.throws(() => applyCommand(gating, command({ type: "pack", lot: "packed-ajwa-01", serial: "before-qa", grams: 1000 })), /Quality review/);
assert.equal(balance(complete, "downgraded-ajwa-01", "quality-hold"), 4000);
assert.equal(complete.packages[0].packing?.bestBefore, "2027-01-15");
assert.equal(searchCatalog(complete.catalog ?? [], "  SAMPLE  ", "packaging", false)[0]?.id, "demo-box-type");
assert.equal(templateEntry.type, "catalog-add");
assert.throws(() => applyCommand(complete, command({ type: "catalog-add", entry: {
  id: "duplicate", kind: "packaging", name: "SAMPLE  BOX", aliases: [], source: "Duplicate",
} })), /already in use/);
const duplicate = applyCommand(complete, command({ type: "catalog-add", entry: {
  id: "older-box", kind: "packaging", name: "Legacy carton", aliases: [], source: "Historical",
} }, "older-box"));
const merged = applyCommand(duplicate, command({ type: "catalog-merge", entryId: "older-box", targetId: "demo-box-type", reason: "Duplicate packaging" }, "merged"));
assert.equal(findCatalogEntry(merged.catalog ?? [], "older-box")?.id, "demo-box-type");
assert.equal(searchCatalog(merged.catalog ?? [], "legacy carton", "packaging", false)[0]?.id, "demo-box-type");
console.log("PASS: catalog search, normalized duplicates, merge lineage, SOP sequence and quality release gate.");

const count = command({
  type: "record-count", reference: "COUNT-01", lot: "packed-ajwa-01", location: "warehouse",
  observed: 47_500, evidence: "Count sheet A",
}, "count-record");
const counted = applyCommand(complete, count);
assert.equal(balance(counted, "packed-ajwa-01", "warehouse"), 48_000);
assert.throws(() => applyCommand(counted, { ...count, id: "duplicate-count" }), /already exists/);
const review = command({ type: "review-count", reference: "COUNT-01", decision: "approve", reason: "Independent reweigh" }, "count-approval");
const approvedCount = applyCommand(counted, review);
assert.equal(balance(approvedCount, "packed-ajwa-01", "warehouse"), 47_500);
assert.equal(balance(approvedCount, "packed-ajwa-01", "count-loss"), 500);
assert.throws(() => applyCommand(approvedCount, { ...review, id: "second-review" }), /pending count/);
const movedAfterCount = applyCommand(counted, relocate);
const restoredBalance = applyCommand(movedAfterCount, reverse);
assert.equal(balance(restoredBalance, "packed-ajwa-01", "warehouse"), 48_000);
assert.throws(() => applyCommand(restoredBalance, review), /Stock changed after this count/);
const positive = applyCommand(approvedCount, { ...count, id: "another-count", reference: "COUNT-02", observed: 48_100 } as Command);
const gain = applyCommand(positive, { ...review, id: "another-review", reference: "COUNT-02" } as Command);
assert.equal(balance(gain, "packed-ajwa-01", "warehouse"), 48_100);
assert.equal(balance(gain, "packed-ajwa-01", "count-gain"), -600);
assert.deepEqual(reconcileLot(gain, gain.lots.find(lot => lot.id === "packed-ajwa-01")!), { recorded: 52_000, difference: 0, negativeLocations: [] });
console.log("PASS: count approval, shortages, found stock, duplicate count prevention and stale reconciliation.");

const named = { cycleId: "east-next-season" };
const namedDraft = applyCommand(complete, command({
  type: "report", ...named, notes: "East block", treatment: "No application",
  cultivation: { origin: "test-origin", declaration: "none", applications: [], measurements: { treeCount: 24, rainfallMm: 0 } },
}, "cycle-draft"));
assert.deepEqual(namedDraft.reports.at(-1)?.cultivation?.measurements, { treeCount: 24, rainfallMm: 0 });
assert.equal(namedDraft.stage, "harvested");
assert.equal(namedDraft.cycles?.[0].stage, "planned");
const namedSubmitted = applyCommand(namedDraft, command({ type: "submit", ...named }, "cycle-submit"));
const namedApproved = applyCommand(namedSubmitted, command({ type: "review", ...named, approve: true, reason: "East block approved" }, "cycle-review"));
assert.equal(namedApproved.cycles?.[0].stage, "active");
assert.equal(namedApproved.shipments.find(item => item.id === "demo-ready")?.state, "ready");
assert.throws(() => applyCommand(namedApproved, command({ type: "stage", ...named, stage: "growing" })), /Record stage evidence/);
assert.throws(() => applyCommand(namedApproved, command({ type: "stage", ...named, stage: "growing",
  observation: { date: "2026-12-02", evidence: "Invalid sample", measurements: { maturityPercent: 101 } },
})), /measurements within/);
let east = namedApproved;
for (const stage of ["growing", "maturing", "harvest-ready", "harvesting"] as const) {
  east = applyCommand(east, command({
    type: "stage", ...named, stage,
    observation: { date: "2026-12-02", evidence: "East field log", measurements: { estimatedYieldKg: 38.25 } },
  }, `east-${stage}`));
}
assert.equal(east.cycles?.[0].observations?.at(-1)?.measurements?.estimatedYieldKg, 38.25);
assert.throws(() => applyCommand(east, command({ type: "stage", ...named, stage: "harvested", observation: { date: "2026-12-02", evidence: "Close" } })), /at least one harvest pass/);
east = applyCommand(east, command({ type: "harvest", ...named, lot: "east-01", date: "2026-12-02", grams: 2000 }, "east-harvest"));
const eastLot = east.lots.find(lot => lot.id === "east-01");
assert.equal(eastLot?.plotId, "demo-east");
assert.equal(eastLot?.plotRevision, 1);
assert.equal(east.reports[eastLot!.reportRevision! - 1].cycleId, "east-next-season");
assert.equal(east.lots.find(lot => lot.id === "field-ajwa-01")?.reportRevision, 1);
const revisedPlot = applyCommand(east, command({
  type: "save-plot", plotId: "demo-east", name: "East block revised", boundary: demoBoundaries.plot,
  evidence: { source: "Survey file A", surveyedOn: "2026-11-20", accuracyMetres: 2 },
}, "new-plot-revision"));
assert.equal(revisedPlot.plots?.[0].boundaries.length, 2);
assert.equal(revisedPlot.plots?.[0].evidence?.[0].revision, 2);
assert.deepEqual(overlappingPlots([{ id: "original", name: "Original plot", boundaries: revisedPlot.boundaries.plot }, ...revisedPlot.plots!]),
  [["Original plot", "East block revised"]]);
assert.equal(revisedPlot.lots.find(lot => lot.id === "east-01")?.plotRevision, 1);
assert.throws(() => applyCommand(revisedPlot, command({ type: "harvest", ...named, lot: "east-02", date: "2026-12-02", grams: 1000 })), /current plot boundary/);
console.log("PASS: named plot and cycle isolation, dated stages and immutable harvest provenance.");

const beforePickup = replayOperations(example.slice(0, example.findIndex(item => item.type === "pickup")));
const trackedPickup = applyCommand(beforePickup, command({
  type: "pickup", lot: "field-ajwa-01", grams: 20_000,
  transfer: { reference: "transfer-a", destination: "demo-warehouse", carrier: "Rehearsal carrier" },
}, "tracked-pickup"));
const partialTransferReceipt = applyCommand(trackedPickup, command({
  type: "receipt", lot: "field-ajwa-01", receiptRef: "tracked-001", transferRef: "transfer-a",
  accepted: 9_000, rejected: 1_000, storage: "bin-demo-dry",
}, "tracked-receipt"));
const transfer = partialTransferReceipt.transfers?.[0];
assert.equal(transfer!.grams - transfer!.accepted - transfer!.rejected, 10_000);
assert.equal(balance(partialTransferReceipt, "field-ajwa-01", "bin-demo-dry"), 9000);
const closedTransfer = applyCommand(partialTransferReceipt, command({
  type: "close-transfer", transferRef: "transfer-a", outstandingGrams: 10_000, reason: "Confirmed missing at destination",
}, "shortage-close"));
assert.equal(closedTransfer.transfers?.[0].shortage?.grams, 10_000);
assert.equal(balance(closedTransfer, "field-ajwa-01", "transit"), 0);
assert.equal(balance(closedTransfer, "field-ajwa-01", "transit-shortage"), 10_000);

const secondReleasedLot = applyCommand(complete, command({
  type: "review-quality", lot: "downgraded-ajwa-01", review: { decision: "pass", reference: "Reinspection", notes: "Released after inspection" },
}, "secondary-release"));
const mixed = applyCommand(secondReleasedLot, command({
  type: "pack-mixed", serial: "mixed-box", contents: [{ lot: "packed-ajwa-01", grams: 1400 }, { lot: "downgraded-ajwa-01", grams: 600 }],
  packing: { packagingCode: "demo-box-type", labelRevision: "demo-v1", storageInstructions: "Dry storage" },
}, "mixed-pack"));
assert.equal(mixed.packages.find(box => box.serial === "mixed-box")?.grams, 2000);
assert.equal(balance(mixed, "downgraded-ajwa-01", "packed"), 600);
const mixedRecall = applyCommand(mixed, command({ type: "recall", lot: "downgraded-ajwa-01" }, "mixed-recall"));
assert.equal(mixedRecall.packages.find(box => box.serial === "mixed-box")?.recalled, true);

const plantedBlock = complete.plots!.find(plot => plot.id === "demo-east")!;
assert.equal(plantedBlock.plantings?.reduce((total, item) => total + item.trees, 0), 120);
const planting = plantedBlock.plantings!.find(item => item.id === "ajwa-planting")!;
const fast = { cycleId: "fast-2026" };
const register = command({ type: "start-cycle", ...fast, plotId: plantedBlock.id, varietyId: planting.varietyId,
  plantingId: planting.id, season: "FAST season" }, "fast-register");
let pilot = applyCommand(complete, register);
const firstPass = command({ type: "harvest", ...fast, lot: "fast-pass-one", grams: 10_000, date: "2026-12-02" }, "fast-harvest-one");
assert.throws(() => applyCommand(pilot, firstPass), /approved field report/);
pilot = applyCommand(pilot, command({ type: "report", ...fast, notes: "Measured orchard block.", treatment: "No applications",
  cultivation: { origin: "test-origin", declaration: "none", applications: [] } }, "fast-report"));
pilot = applyCommand(pilot, command({ type: "submit", ...fast }, "fast-submit"));
pilot = applyCommand(pilot, command({ type: "review", ...fast, approve: true, reason: "Reviewed report" }, "fast-review"));
const finish = command({ type: "finish-harvest", ...fast }, "fast-finish");
assert.throws(() => applyCommand(pilot, finish), /at least one harvest pass/);
pilot = applyCommand(pilot, firstPass);
assert.equal(pilot.cycles?.find(cycle => cycle.id === fast.cycleId)?.stage, "active");
pilot = applyCommand(pilot, command({ type: "harvest", ...fast, lot: "fast-pass-two", grams: 2000, date: "2026-12-02" }, "fast-harvest-two"));
pilot = applyCommand(pilot, finish);
assert.equal(balance(pilot, "fast-pass-one", "field") + balance(pilot, "fast-pass-two", "field"), 12_000);
assert.equal(pilot.cycles?.find(cycle => cycle.id === fast.cycleId)?.stage, "harvested");
assert.throws(() => applyCommand(pilot, command({ type: "harvest", ...fast, lot: "fast-pass-extra", grams: 100, date: "2026-12-02" })), /active cycle/);
pilot = applyCommand(pilot, command({ type: "add-planting", plotId: plantedBlock.id,
  planting: { ...planting, trees: 81 } }, "fast-tree-count"));
assert.equal(pilot.cycles?.find(cycle => cycle.id === fast.cycleId)?.planting?.trees, 80);
assert.equal(pilot.plots?.find(plot => plot.id === plantedBlock.id)?.plantings?.find(item => item.id === planting.id)?.trees, 81);
assert.throws(() => applyCommand(pilot, command({ type: "add-planting", plotId: plantedBlock.id,
  planting: { ...planting, trees: 1.5 } })), /positive whole number/);
console.log("PASS: 120-tree block, planting provenance, immediate harvest eligibility, multiple passes and explicit closure.");
