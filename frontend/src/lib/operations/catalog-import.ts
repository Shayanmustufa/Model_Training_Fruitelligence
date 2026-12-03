import { createHash } from "node:crypto";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { z } from "zod";
import { catalogEntryInput, operationSiteId } from "./live-contract";
import { applyCommand, initialWorkflow } from "./workflow";
import { operationStore } from "./postgres";

const manifestSchema = z.object({
  version: z.literal(1),
  importId: operationSiteId,
  entries: z.array(catalogEntryInput).min(1).max(200),
}).strict();

export function prepareCatalogImport(raw: unknown) {
  const manifest = manifestSchema.parse(raw);
  const commands = manifest.entries.map(entry => ({
    id: createHash("sha256").update(`catalog-import:${manifest.importId}:${entry.id}`).digest("hex"),
    input: { type: "catalog-add", entry } as const,
  }));
  if (new Set(commands.map(item => item.id)).size !== commands.length) throw new Error("Catalog import repeats a record code.");
  commands.reduce((state, command) => applyCommand(state, {
    ...command.input, id: command.id, at: "2000-01-01T00:00:00.000Z",
  }), initialWorkflow());
  return commands;
}

export async function importCatalog<TQuery extends PgQueryResultHKT, TSchema extends Record<string, unknown>>(
  db: PgDatabase<TQuery, TSchema>, supervisorId: string, siteId: string, commands: ReturnType<typeof prepareCatalogImport>,
) {
  return db.transaction(async tx => {
    const store = operationStore(tx);
    let revision = (await store.read(supervisorId, siteId)).revision;
    let imported = 0;
    for (const command of commands) {
      const result = await store.run(supervisorId, siteId, { input: command.input, commandId: command.id, expectedRevision: revision });
      revision = result.revision;
      if (!result.replayed) imported++;
    }
    return imported;
  });
}
