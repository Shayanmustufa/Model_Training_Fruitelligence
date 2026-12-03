import { and, asc, eq, isNull } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { operationInventoryOutbox, operationSites } from "../db/operations-schema";

export function inventoryOutbox<TQuery extends PgQueryResultHKT, TSchema extends Record<string, unknown>>(db: PgDatabase<TQuery, TSchema>) {
  const pending = (siteId: string) => and(eq(operationInventoryOutbox.siteId, siteId), isNull(operationInventoryOutbox.acknowledgedAt));
  return {
    async baseline(siteId: string) {
      const [row] = await db.select({ revision: operationSites.revision, snapshot: operationSites.snapshot })
        .from(operationSites).where(eq(operationSites.id, siteId));
      if (!row) return null;
      const balances = new Map<string, { lot: string; location: string; grams: number }>();
      const record = (lot: string, location: string, change: number) => {
        const key = JSON.stringify([lot, location]);
        const grams = (balances.get(key)?.grams ?? 0) + change;
        balances.set(key, { lot, location, grams });
      };
      for (const move of row.snapshot.movements) {
        record(move.lot, move.from, -move.grams);
        record(move.lot, move.to, move.grams);
      }
      return {
        version: 1 as const, siteId, throughRevision: row.revision, quantityUnit: "g" as const,
        balances: [...balances.values()].filter(item => item.grams !== 0),
      };
    },
    async next(siteId: string) {
      const [row] = await db.select({ envelope: operationInventoryOutbox.envelope }).from(operationInventoryOutbox)
        .where(pending(siteId)).orderBy(asc(operationInventoryOutbox.revision)).limit(1);
      return row?.envelope ?? null;
    },
    async acknowledge(siteId: string, revision: number, receipt: string) {
      if (!Number.isSafeInteger(revision) || revision < 1 || revision > 2_147_483_647 || !receipt.trim() || receipt.length > 160)
        throw new Error("Provide a valid revision and downstream receipt reference.");
      return db.transaction(async tx => {
        const [site] = await tx.select({ id: operationSites.id }).from(operationSites).where(eq(operationSites.id, siteId)).for("update");
        if (!site) throw new Error("Operation site does not exist.");
        const target = and(eq(operationInventoryOutbox.siteId, siteId), eq(operationInventoryOutbox.revision, revision));
        const [row] = await tx.select().from(operationInventoryOutbox).where(target);
        if (!row) throw new Error("Movement batch does not exist.");
        if (row.receipt !== null) {
          if (row.receipt !== receipt) throw new Error("Movement batch already has a different receipt.");
          return { replayed: true };
        }
        const [head] = await tx.select({ revision: operationInventoryOutbox.revision }).from(operationInventoryOutbox)
          .where(pending(siteId)).orderBy(asc(operationInventoryOutbox.revision)).limit(1);
        if (head?.revision !== revision) throw new Error("Acknowledge the oldest pending movement batch first.");
        await tx.update(operationInventoryOutbox).set({ acknowledgedAt: new Date(), receipt }).where(target);
        return { replayed: false };
      });
    },
  };
}
