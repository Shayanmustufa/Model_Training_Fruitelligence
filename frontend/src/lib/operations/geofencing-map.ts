import { contains, covers, overlappingPlots, validateBoundary, type Boundary, type Position } from "./workflow";
import type { Crop, Zone } from "./geofencing";

export const maxSimulationPoints = 160;
const epsilon = 1e-9;
const rad = Math.PI / 180;

export function zoneGeometryIssue(kind: Zone["kind"], boundary: Boundary, zones: Zone[], farmId?: string) {
  try { validateBoundary(boundary); } catch { return "invalidBoundary"; }
  if (kind !== "block") return null;
  const farm = zones.find(zone => zone.kind === "farm" && zone.id === farmId);
  if (!farm || !covers(farm.boundary, boundary)) return "outsideFarm";
  const siblings = zones.filter(zone => zone.kind === "block" && zone.farmId === farmId)
    .map(zone => ({ id: zone.id, name: zone.name, boundaries: [zone.boundary] }));
  if (overlappingPlots([...siblings, { id: "draft", name: "", boundaries: [boundary] }]).length) return "overlap";
  return null;
}

export function blockStatus(id: string, crops: Crop[], today: string) {
  const records = crops.filter(crop => crop.blockId === id);
  if (records.some(crop => crop.stage === "approved" && crop.due <= today)) return "harvestReady";
  if (records.some(crop => crop.stage === "assigned")) return "assigned";
  if (records.some(crop => crop.stage === "approved")) return "growing";
  if (records.some(crop => crop.stage === "pending")) return "pending";
  return "noActiveCrop";
}
export type BlockStatus = ReturnType<typeof blockStatus>;

export function areaHectares(boundary: Boundary) {
  const ring = boundary.coordinates[0];
  const origin = ring[0][0];
  // Spherical polygon approximation in square metres, converted to hectares.
  const area = ring.slice(0, -1).reduce((sum, a, index) => {
    const b = ring[index + 1];
    return sum + ((b[0] - origin) - (a[0] - origin)) * rad * (Math.sin(a[1] * rad) + Math.sin(b[1] * rad));
  }, 0);
  return Math.abs(area) * (6371008.8 ** 2 / 2) / 10000;
}

export function pointBetween(a: Position, b: Position, ratio: number): Position {
  return [a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio];
}

export function samePosition(a: Position, b: Position) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]) < epsilon;
}

export function zoneInterior(zone: Zone): Position {
  const ring = zone.boundary.coordinates[0];
  const latitudes = [...new Set(ring.map(p => p[1]))].sort((a, b) => a - b);
  let best: Position = ring[0];
  let width = 0;
  for (let i = 1; i < latitudes.length; i++) {
    const y = (latitudes[i] + latitudes[i - 1]) / 2;
    const crossings: number[] = [];
    for (let j = 1; j < ring.length; j++) {
      const a = ring[j - 1], b = ring[j];
      if ((a[1] > y) !== (b[1] > y)) crossings.push(pointBetween(a, b, (y - a[1]) / (b[1] - a[1]))[0]);
    }
    crossings.sort((a, b) => a - b);
    for (let j = 1; j < crossings.length; j += 2) {
      const span = crossings[j] - crossings[j - 1];
      if (span > width) { width = span; best = [(crossings[j] + crossings[j - 1]) / 2, y]; }
    }
  }
  return best;
}

export type Crossing = { zoneId: string; entered: boolean; point: Position; segment: number; fraction: number };

function edgeFraction(a: Position, b: Position, c: Position, d: Position) {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1];
  const denominator = rx * sy - ry * sx;
  if (Math.abs(denominator) < 1e-15) return null;
  const x = c[0] - a[0], y = c[1] - a[1];
  const t = (x * sy - y * sx) / denominator;
  const u = (x * ry - y * rx) / denominator;
  return t > epsilon && t < 1 - epsilon && u >= -epsilon && u <= 1 + epsilon ? t : null;
}

export function boundaryCrossings(zones: Zone[], path: Position[]): Crossing[] {
  if (path.length < 2) return [];
  return zones.flatMap(zone => {
    let inside = contains(zone.boundary, path[0]);
    const ring = zone.boundary.coordinates[0];
    const events: Crossing[] = [];
    for (let segment = 0; segment < path.length - 1; segment++) {
      const a = path[segment], b = path[segment + 1];
      if (samePosition(a, b)) continue;
      const cuts = [0, 1];
      for (let j = 1; j < ring.length; j++) {
        const cut = edgeFraction(a, b, ring[j - 1], ring[j]);
        if (cut !== null) cuts.push(cut);
      }
      cuts.sort((x, y) => x - y);
      for (let j = 1; j < cuts.length; j++) {
        if (cuts[j] - cuts[j - 1] <= epsilon) continue;
        const fraction = cuts[j - 1];
        const nextInside = contains(zone.boundary, pointBetween(a, b, (fraction + cuts[j]) / 2));
        if (inside !== nextInside) {
          events.push({ segment, fraction, entered: nextInside, point: pointBetween(a, b, fraction), zoneId: zone.id });
          inside = nextInside;
        }
      }
    }
    return events;
  }).sort((a, b) => a.segment - b.segment || a.fraction - b.fraction);
}

export function includeSimulationPoint(path: Position[], point: Position) {
  if (path.length && samePosition(path.at(-1)!, point)) return path;
  const next = [...path, point];
  if (next.length <= maxSimulationPoints) return next;
  // Retain the ends and decimate evenly so longer drags still reach their final position.
  return next.filter((_, index) => index % 2 === 0 || index === next.length - 1);
}
