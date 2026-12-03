import { defineConfig } from "drizzle-kit";
import { requireDirectUrl } from "./scripts/db-common";

export default defineConfig({
  dialect: "postgresql",
  schema: ["./src/lib/db/auth-schema.ts", "./src/lib/db/schema.ts", "./src/lib/db/workbench-schema.ts", "./src/lib/db/operations-schema.ts"],
  out: "./drizzle",
  dbCredentials: process.env.DIRECT_DATABASE_URL ? { url: requireDirectUrl() } : undefined,
  strict: true,
});
