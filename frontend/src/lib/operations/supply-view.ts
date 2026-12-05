import { balance, storageLocations, type Workflow } from "./workflow";
import type { FenceState } from "./geofencing";

export type SupplyRecord = {
  id: string;
  fruit: string;
  variety: string;
  stage: string;
  stockGrams: number;
  grade?: string;
  location: string;
  attention: boolean;
};

export function previewSupplyRecords(state: FenceState): SupplyRecord[] {
  const zoneName = (id?: string) => state.zones.find(zone => zone.id === id)?.name ?? "—";
  return state.crops.map(crop => ({
    id: crop.id,
    fruit: crop.fruit,
    variety: crop.variety,
    stage: crop.stage,
    stockGrams: ["inventory", "warehouse", "packed"].includes(crop.stage) ? (crop.packing?.grams ?? crop.harvest?.grams ?? 0) : 0,
    location: zoneName(crop.warehouseId ?? crop.blockId),
    attention: ["pending", "harvested"].includes(crop.stage),
  }));
}

export function liveSupplyRecords(state: Workflow): SupplyRecord[] {
  const locations = storageLocations(state);
  return state.lots.filter(lot => !lot.returnInput).map(lot => ({
    id: lot.id,
    fruit: "",
    variety: "",
    stage: (state.recalledLots ?? []).includes(lot.id) ? "recalled" : lot.quality?.decision === "hold" ? "hold" : lot.runId ? "processed" : "harvested",
    stockGrams: locations.reduce((sum, location) => sum + balance(state, lot.id, location), 0),
    grade: lot.grade,
    location: locations.filter(location => balance(state, lot.id, location) > 0).join(", ") || "—",
    attention: (state.recalledLots ?? []).includes(lot.id) || lot.quality?.decision === "hold" || (state.stockCounts ?? []).some(count => count.lot === lot.id && count.status === "pending"),
  }));
}
