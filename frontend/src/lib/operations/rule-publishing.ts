import { eq, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { operationRuleSets } from "../db/operations-schema";
import type { ReviewedRules } from "./assurance-contract";

export async function publishReviewedRules<TQuery extends PgQueryResultHKT, TSchema extends Record<string, unknown>>(
  db: PgDatabase<TQuery, TSchema>, rules: ReviewedRules, supersedes?: string,
) {
  if (supersedes === rules.version) throw new Error("A replacement needs a different version.");
  return db.transaction(async tx => {
    await tx.insert(operationRuleSets).values({ version: rules.version, rules }).onConflictDoNothing();
    const [replacement] = await tx.select({
      matches: sql<boolean>`${operationRuleSets.rules} = ${JSON.stringify(rules)}::jsonb`,
      retiredAt: operationRuleSets.retiredAt,
    }).from(operationRuleSets).where(eq(operationRuleSets.version, rules.version)).for("update");
    if (!replacement?.matches || replacement.retiredAt) throw new Error("Publish changes under a new active version.");
    if (!supersedes) return;
    const [previous] = await tx.select().from(operationRuleSets).where(eq(operationRuleSets.version, supersedes)).for("update");
    if (!previous) throw new Error("The rule version to replace does not exist.");
    if (previous.retiredAt) {
      if (previous.supersededBy === rules.version) return;
      throw new Error("The previous rule version is already retired.");
    }
    await tx.update(operationRuleSets).set({ retiredAt: new Date(), supersededBy: rules.version })
      .where(eq(operationRuleSets.version, supersedes));
  });
}
