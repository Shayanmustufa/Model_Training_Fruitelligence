import type { Command, Movement } from "./workflow";

export type InventoryEnvelope = {
  version: 1;
  idempotencyKey: string;
  siteId: string;
  revision: number;
  operation: Command["type"];
  recordedAt: string;
  quantityUnit: "g";
  transferRef?: string;
  movements: Pick<Movement, "id" | "lot" | "from" | "to" | "grams" | "reverses">[];
};

export type InventoryHandoff = { pending: number; acknowledged: number; oldestPendingRevision: number | null };

export function inventoryEnvelope(siteId: string, revision: number, command: Command, movements: Movement[]): InventoryEnvelope {
  const transferRef = command.type === "pickup" ? command.transfer?.reference :
    command.type === "receipt" || command.type === "close-transfer" ? command.transferRef : undefined;
  return {
    version: 1, idempotencyKey: `fruitelligence:${siteId}:${revision}`,
    siteId, revision, operation: command.type, recordedAt: command.at, quantityUnit: "g",
    ...(transferRef ? { transferRef } : {}),
    movements: movements.map(({ id, lot, from, to, grams, reverses }) => ({
      id, lot, from, to, grams, ...(reverses ? { reverses } : {}),
    })),
  };
}
