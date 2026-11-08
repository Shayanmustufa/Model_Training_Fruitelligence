import { readFileSync, writeFileSync } from "node:fs";

// The pinned Better Auth adapter inserts IDs with SQL DEFAULT. Keep the
// generated Drizzle schema aligned with PostgreSQL's UUID text defaults.
const path = new URL("../src/lib/db/auth-schema.ts", import.meta.url);
let schema = readFileSync(path, "utf8");
schema = schema.replace('import { relations } from "drizzle-orm";', 'import { relations, sql } from "drizzle-orm";');
const ids = (schema.match(/text\("id"\)\.primaryKey\(\)/g) ?? []).length;
if (ids !== 6) throw new Error(`Expected six generated Better Auth text IDs, received ${ids}. Review its schema before migration.`);
schema = schema.replaceAll('text("id").primaryKey()', 'text("id").default(sql`gen_random_uuid()::text`).primaryKey()');
writeFileSync(path, schema);
