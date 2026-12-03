import { z } from "zod";

const localCode = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,89}$/);
const receiverCode = z.string().trim().min(1).max(160);
const revision = z.number().int().min(0).max(2_147_483_647);
const mapping = z.object({
  version: z.literal(1),
  mappingId: localCode,
  sourceSiteId: localCode,
  receiverSiteId: receiverCode,
  lots: z.record(localCode, receiverCode),
  locations: z.record(localCode, receiverCode),
}).strict();
const common = { version: z.literal(1), siteId: localCode, quantityUnit: z.literal("g") };
const baseline = z.object({
  ...common,
  throughRevision: revision,
  balances: z.array(z.object({ lot: localCode, location: localCode, grams: z.number().int() }).strict()),
}).strict();
const batch = z.object({
  ...common,
  revision,
  idempotencyKey: z.string(),
  operation: localCode,
  recordedAt: z.string().datetime(),
  transferRef: localCode.optional(),
  movements: z.array(z.object({
    id: localCode, lot: localCode, from: localCode, to: localCode, grams: z.number().int().positive(), reverses: localCode.optional(),
  }).strict()).min(1),
}).strict();

export function mapInventory(rawMap: unknown, rawBatch: unknown) {
  const manifest = mapping.parse(rawMap);
  const input = z.union([baseline, batch]).parse(rawBatch);
  if (input.siteId !== manifest.sourceSiteId) throw new Error("Mapping belongs to a different operation site.");
  const distinctLots = Object.values(manifest.lots);
  if (distinctLots.length !== new Set(distinctLots).size) throw new Error("Distinct source lots require different receiver lot IDs.");
  const missing = new Set<string>();
  const receiverId = (type: "lots" | "locations", code: string) => {
    if (Object.hasOwn(manifest[type], code)) return manifest[type][code];
    missing.add(`${type}.${code}`);
    return "";
  };
  const identity = { mappingId: manifest.mappingId, receiverSiteId: manifest.receiverSiteId };
  const mapped = "balances" in input ? {
    ...input, ...identity,
    balances: input.balances.map(item => ({
      ...item, receiverLotId: receiverId("lots", item.lot), receiverLocationId: receiverId("locations", item.location),
    })),
  } : {
    ...input, ...identity,
    movements: input.movements.map(item => ({
      ...item, receiverLotId: receiverId("lots", item.lot), receiverFrom: receiverId("locations", item.from), receiverTo: receiverId("locations", item.to),
    })),
  };
  if (missing.size) throw new Error(`Missing inventory mappings: ${[...missing].sort().join(", ")}`);
  if ("movements" in mapped) {
    if (mapped.revision < 1 || mapped.idempotencyKey !== `fruitelligence:${mapped.siteId}:${mapped.revision}`)
      throw new Error("Movement batch idempotency key does not match its site and revision.");
    if (mapped.movements.some(item => item.receiverFrom === item.receiverTo))
      throw new Error("A movement maps to the same source and destination location.");
  }
  return mapped;
}
