export const fruitIds = Object.freeze(["apple", "banana", "guava"] as const);
export const grades = Object.freeze(["A", "B", "C"] as const);
export type Fruit = (typeof fruitIds)[number];
export type Grade = (typeof grades)[number];
export type ShowcaseBatch = Readonly<{
  id: string;
  fruit: Fruit;
  grade: Grade;
  stockKg: number;
  orchardKey: "riverbend" | "sunrise" | "greenValley";
  harvestDate: string;
  stage: "storage" | "ready";
  handlingKey: Grade;
}>;

// Fixed illustrative records, never inference results or current inventory.
export const batches: readonly ShowcaseBatch[] = Object.freeze([
  { id: "APP-A", fruit: "apple", grade: "A", stockKg: 180, orchardKey: "riverbend", harvestDate: "2026-09-15", stage: "ready", handlingKey: "A" },
  { id: "APP-B", fruit: "apple", grade: "B", stockKg: 90, orchardKey: "riverbend", harvestDate: "2026-09-15", stage: "storage", handlingKey: "B" },
  { id: "APP-C", fruit: "apple", grade: "C", stockKg: 30, orchardKey: "riverbend", harvestDate: "2026-09-15", stage: "storage", handlingKey: "C" },
  { id: "BAN-A", fruit: "banana", grade: "A", stockKg: 240, orchardKey: "sunrise", harvestDate: "2026-09-16", stage: "ready", handlingKey: "A" },
  { id: "BAN-B", fruit: "banana", grade: "B", stockKg: 120, orchardKey: "sunrise", harvestDate: "2026-09-16", stage: "storage", handlingKey: "B" },
  { id: "BAN-C", fruit: "banana", grade: "C", stockKg: 40, orchardKey: "sunrise", harvestDate: "2026-09-16", stage: "storage", handlingKey: "C" },
  { id: "GUA-A", fruit: "guava", grade: "A", stockKg: 120, orchardKey: "greenValley", harvestDate: "2026-09-17", stage: "ready", handlingKey: "A" },
  { id: "GUA-B", fruit: "guava", grade: "B", stockKg: 60, orchardKey: "greenValley", harvestDate: "2026-09-17", stage: "storage", handlingKey: "B" },
  { id: "GUA-C", fruit: "guava", grade: "C", stockKg: 20, orchardKey: "greenValley", harvestDate: "2026-09-17", stage: "storage", handlingKey: "C" },
].map((batch) => Object.freeze(batch as ShowcaseBatch)));

export function getBatch(id: string): ShowcaseBatch {
  const batch = batches.find((candidate) => candidate.id === id);
  if (!batch) throw new Error(`Unknown illustrative batch: ${id}`);
  return batch;
}

export const conversationScenarios = Object.freeze([
  Object.freeze({ id: "quality", batchId: "APP-C" }),
  Object.freeze({ id: "storage", batchId: "BAN-B" }),
  Object.freeze({ id: "stock", batchId: "APP-A" }),
  Object.freeze({ id: "handling", batchId: "GUA-C" }),
] as const);

export const notificationScenarios = Object.freeze([
  Object.freeze({ id: "handling", batchId: "APP-C" }),
  Object.freeze({ id: "stock", batchId: "BAN-A" }),
  Object.freeze({ id: "ready", batchId: "APP-A" }),
] as const);
