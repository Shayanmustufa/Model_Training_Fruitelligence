import "server-only";
import { getDb } from "@/lib/db";
import { createWorkbenchService } from "./service";
function setting(name: string, fallback: number) {
  const value = process.env[name];
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value)) throw new Error("Invalid workbench configuration");
  return Number(value);
}
export function workbenchService() {
  return createWorkbenchService(getDb().$client, {
    stagingLimitBytes: setting("WORKBENCH_STAGING_MAX_BYTES", 500_000_000),
    databaseLimitBytes: setting("WORKBENCH_DATABASE_MAX_BYTES", 850_000_000),
  });
}
