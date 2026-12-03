import fixture from "../../../../docs/farm-to-dispatch.fixture.json";
import { applyCommand, initialWorkflow, toGrams, type Boundary, type Command } from "./workflow";

export const demoBoundaries = { farm: fixture.farm.boundary as Boundary, plot: fixture.plot.boundary as Boundary };

type DemoCommand<T = Command> = T extends Command ? Omit<T, "id" | "at"> : never;
export type OperationInput = DemoCommand;

export function replayOperations(commands: Command[]) {
  return commands.reduce(applyCommand, initialWorkflow());
}

export function completedAjwaDemo() {
  const state = replayOperations(exampleOperations());
  const at = "2026-11-20T10:00:00.000Z";
  const dispatched = applyCommand(state, { type: "dispatch", shipment: "demo-ready", id: "sample-dispatch", at });
  return applyCommand(dispatched, { type: "deliver", shipment: "demo-ready", reference: "FAST-DEMO-POD-001", id: "sample-delivery", at });
}

export function exampleOperations() {
  const inputs: OperationInput[] = [
    { type: "boundary", site: "farm", boundary: demoBoundaries.farm },
    { type: "boundary", site: "plot", boundary: demoBoundaries.plot },
    { type: "save-plot", plotId: "demo-east", name: "East orchard block", boundary: {
      type: "Polygon", coordinates: [[[67.112, 25.105], [67.116, 25.105], [67.116, 25.11], [67.112, 25.11], [67.112, 25.105]]],
    } },
    { type: "catalog-add", entry: { id: "demo-date", kind: "commodity", name: "Date", aliases: [], source: "Synthetic fruit catalog" } },
    { type: "catalog-add", entry: { id: "demo-ajwa", kind: "variety", name: "Ajwa", commodityId: "demo-date", aliases: [], source: "Synthetic variety catalog" } },
    { type: "catalog-add", entry: { id: "demo-amber", kind: "variety", name: "Amber", commodityId: "demo-date", aliases: [], source: "Synthetic variety catalog" } },
    { type: "add-planting", plotId: "demo-east", planting: { id: "ajwa-planting", commodityId: "demo-date", varietyId: "demo-ajwa", trees: 80 } },
    { type: "add-planting", plotId: "demo-east", planting: { id: "amber-planting", commodityId: "demo-date", varietyId: "demo-amber", trees: 40 } },
    { type: "start-cycle", cycleId: "east-next-season", plotId: "demo-east", varietyId: "demo-amber", season: "Next season" },
    { type: "facility", facility: { id: "demo-warehouse", name: "Demo receiving warehouse", kind: "warehouse", position: [67.115, 25.113] } },
    { type: "storage-bin", bin: { id: "demo-dry", facility: "demo-warehouse", name: "Dry storage" } },
    { type: "report", notes: "Ajwa orchard inspected. Pollination and irrigation recorded in the field log.", treatment: "No treatments declared in this synthetic season.",
      cultivation: { origin: "test-origin", declaration: "none", applications: [] } },
    { type: "submit" },
    { type: "review", approve: true, reason: "Plot and field observations reviewed." },
    ...fixture.harvestLots.flatMap(lot => [
      { type: "harvest", lot: lot.id, grams: toGrams(lot.weight), date: lot.harvestDate } as const,
      { type: "pickup", lot: lot.id, grams: toGrams(lot.weight) } as const,
    ]),
    { type: "finish-harvest" },
    ...fixture.receipts.map(receipt => ({ type: "receipt", receiptRef: receipt.id, lot: receipt.lotId, accepted: toGrams(receipt.accepted), rejected: toGrams(receipt.rejected) } as const)),
    { type: "catalog-add", entry: { id: "dates-sop-v1", kind: "processing-template", name: "Demo dates grading v1", aliases: [],
      source: "Synthetic SOP", steps: [
        { code: "intake", name: "Intake inspection", optional: false },
        { code: "sort", name: "Grade and sort", optional: false },
        { code: "conditioning", name: "Conditioning", optional: true },
      ] } },
    { type: "start-run", run: fixture.processingRun.id, templateId: "dates-sop-v1", line: "Demo packing line" },
    { type: "run-step", run: fixture.processingRun.id, step: "intake", result: "done", evidence: "Visual intake check recorded." },
    { type: "run-step", run: fixture.processingRun.id, step: "sort", result: "done", evidence: "Separated premium and standard output." },
    { type: "run-step", run: fixture.processingRun.id, step: "conditioning", result: "skipped", evidence: "Conditioning not needed in this fixture." },
    {
      type: "process",
      run: fixture.processingRun.id,
      inputs: fixture.processingRun.inputs.map(item => ({ lot: item.lotId, grams: toGrams(item.weight) })),
      outputs: fixture.processingRun.outputs.map((item, i) => ({ lot: item.lotId, grams: toGrams(item.weight), grade: i === 0 ? "Premium" : "Standard" })),
      loss: toGrams(fixture.processingRun.documentedLoss),
      note: "Received, graded, sorted and reconciled against the packing worksheet.",
    },
    { type: "review-quality", lot: fixture.processingRun.outputs[0].lotId, review: {
      decision: "pass", reference: "demo-inspection-01", notes: "Synthetic human inspection released the premium output.",
    } },
    { type: "review-quality", lot: fixture.processingRun.outputs[1].lotId, review: {
      decision: "hold", reference: "demo-inspection-02", notes: "Standard output remains on hold for review.",
    } },
    { type: "catalog-add", entry: { id: "demo-box-type", kind: "packaging", name: "Demo carton", aliases: ["Sample box"], source: "Synthetic packaging catalog" } },
    ...fixture.packages.map(box => ({ type: "pack", lot: box.lotId, serial: box.serial, grams: toGrams(box.weight),
      packing: { packagingCode: "demo-box-type", labelRevision: "demo-v1", storageInstructions: "Store in a cool, dry place.", bestBefore: "2027-01-15" },
    } as const)),
    { type: "shipment", shipment: "demo-held", destination: "Synthetic market with missing evidence", boxes: [fixture.packages[0].serial] },
    { type: "evaluate", shipment: "demo-held", evidence: "missing" },
    { type: "shipment", shipment: "demo-ready", destination: "Synthetic reviewed market", boxes: [fixture.packages[1].serial] },
    { type: "evaluate", shipment: "demo-ready", evidence: "complete" },
    { type: "release", shipment: "demo-ready" },
  ];
  return inputs.map((input, i): Command => ({ ...input, id: `sample-${i + 1}`, at: new Date(Date.UTC(2026, 10, 20, 8, i)).toISOString() }));
}
