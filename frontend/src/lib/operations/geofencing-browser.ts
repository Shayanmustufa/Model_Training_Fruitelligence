import { calendarDay, type FenceState } from "./geofencing";
import type { Boundary } from "./workflow";

const key = "fruitelligence.geofencing-public-preview.v1";

function rectangle(w: number, s: number, e: number, n: number): Boundary {
  return { type: "Polygon", coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] };
}

export function exampleFence(): FenceState {
  const farmId = "88125ffb-8689-4b21-ac20-8529d205d9b8";
  const blockId = "4462eb43-3402-4619-8694-01e36bb5f19a";
  return {
    revision: 0,
    zones: [
      { id: farmId, name: "Ajwa Farm", kind: "farm", boundary: rectangle(67.107, 25.101, 67.119, 25.117) },
      { id: blockId, farmId, name: "East Orchard", kind: "block", boundary: rectangle(67.11, 25.104, 67.115, 25.11) },
      { id: "a6c5e685-afc0-46e1-8c45-b537a98dd361", name: "Orchard Packing House", kind: "warehouse",
        boundary: rectangle(67.121, 25.111, 67.123, 25.113) },
    ],
    plantings: [{ id: "5533ffb0-7d34-4fd4-b022-f88f77a08c0e", blockId, fruit: "Date", variety: "Ajwa", trees: 120 }],
    crops: [{ id: "7671801c-f95b-49f1-b66d-780ea7c97d64", blockId, fruit: "Date", variety: "Ajwa",
      grower: "Amina", due: calendarDay(), treatments: ["eu-548"], submittedAt: new Date().toISOString(), stage: "pending" }],
  };
}

export function readBrowserFence(): FenceState {
  const raw = localStorage.getItem(key);
  if (!raw) return exampleFence();
  try {
    const state = JSON.parse(raw) as FenceState;
    if (Number.isSafeInteger(state.revision) && state.revision >= 0 &&
      Array.isArray(state.zones) && Array.isArray(state.plantings) && Array.isArray(state.crops)) return state;
  } catch { /* Damaged browser-only demo data falls back to a fresh example. */ }
  return exampleFence();
}

export function writeBrowserFence(state: FenceState): void {
  localStorage.setItem(key, JSON.stringify(state));
}
