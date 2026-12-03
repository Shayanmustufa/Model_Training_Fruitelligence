import { readMigrationFiles } from "drizzle-orm/migrator";

export function compareMigrationHistory(rows: { hash: string; createdAt: string | number }[], folder = "./drizzle") {
  const expected = readMigrationFiles({ migrationsFolder: folder });
  const mismatch = rows.findIndex((row, index) => row.hash !== expected[index]?.hash ||
    Number(row.createdAt) !== expected[index]?.folderMillis);
  return {
    applied: rows.length,
    expected: expected.length,
    pending: mismatch === -1 ? expected.length - rows.length : null,
    mismatchAt: mismatch < 0 ? null : mismatch + 1,
  };
}
