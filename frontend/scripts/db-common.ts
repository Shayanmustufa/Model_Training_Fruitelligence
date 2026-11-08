import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

export interface NeonProject {
  projectId: string;
  region: string;
  production: { branchId: string; host: string };
  development: { branchId: string; host: string };
}

export function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing ${name}. See docs/database-foundation.md.`);
  return value;
}

export function databaseUrl(value: string): URL {
  const url = new URL(value);
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.username || !url.password || url.pathname.length < 2) {
    throw new Error("Expected a PostgreSQL URL with a database and credentials.");
  }
  if (!url.hostname.endsWith(".neon.tech") || !["require", "verify-full"].includes(url.searchParams.get("sslmode") ?? "")) {
    throw new Error("Use a Neon endpoint with sslmode=require or verify-full.");
  }
  if ([...url.searchParams.keys()].some((key) => !["sslmode", "channel_binding"].includes(key))) {
    throw new Error("Only sslmode and channel_binding URL options are supported.");
  }
  url.searchParams.set("sslmode", "verify-full");
  return url;
}

export function requireDirectUrl(): string {
  const value = requiredEnv("DIRECT_DATABASE_URL");
  const url = databaseUrl(value);
  if (url.hostname.includes("-pooler.")) throw new Error("Migrations require a direct endpoint.");
  return url.toString();
}

export function requireRuntimeUrl(): string {
  const value = requiredEnv("DATABASE_URL");
  const runtime = databaseUrl(value);
  const direct = databaseUrl(requireDirectUrl());
  if (decodeURIComponent(runtime.username) !== "fyp_runtime" || decodeURIComponent(runtime.password).length < 32) {
    throw new Error("DATABASE_URL must use fyp_runtime with a password of at least 32 characters.");
  }
  if (runtime.hostname !== direct.hostname.replace(/^([^.]+)\./, "$1-pooler.") || runtime.pathname !== direct.pathname) {
    throw new Error("Runtime and migration URLs must address the same branch and database.");
  }
  return runtime.toString();
}

export function readNeonProject(): NeonProject {
  const project = JSON.parse(readFileSync(resolve(process.cwd(), "neon.project.json"), "utf8")) as NeonProject;
  if (!project.projectId || !project.production?.host || !project.development?.host ||
      project.production.host === project.development.host || project.production.branchId === project.development.branchId) {
    throw new Error("Record distinct Neon production and development endpoints in neon.project.json.");
  }
  return project;
}

export function requireDevelopmentDatabaseUrl(): string {
  const value = requireDirectUrl();
  const project = readNeonProject();
  if (process.env.APP_DATABASE_ENV !== "development" || databaseUrl(value).hostname !== project.development.host) {
    throw new Error("This operation is restricted to the recorded development branch.");
  }
  return value;
}

export function reportDatabaseError(action: string, error: unknown): void {
  const detail = error as { code?: string; cause?: { code?: string } };
  const code = detail?.code ?? detail?.cause?.code;
  // PostgreSQL error objects can contain SQL, passwords, and personal data.
  console.error(`${action} failed${code && /^[A-Z0-9]{5}$/.test(code) ? ` (${code})` : ""}. Check configuration and database access.`);
  process.exitCode = 1;
}
