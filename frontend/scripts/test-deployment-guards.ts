import assert from "node:assert/strict";
import { readNeonProject, requireDevelopmentDatabaseUrl, requireProductionDatabaseUrl, requireProductionRuntimeUrl } from "./db-common";

const project = readNeonProject();
const owner = `postgresql://${project.ownerRole}:owner-password@${project.production.host}/${project.database}?sslmode=require`;
const runtimePassword = "r".repeat(40);
const runtime = `postgresql://fyp_runtime:${runtimePassword}@${project.production.host.replace(/^([^.]+)\./, "$1-pooler.")}/${project.database}?sslmode=require`;
const original = {
  APP_DATABASE_ENV: process.env.APP_DATABASE_ENV,
  PRODUCTION_DIRECT_DATABASE_URL: process.env.PRODUCTION_DIRECT_DATABASE_URL,
  PRODUCTION_DATABASE_URL: process.env.PRODUCTION_DATABASE_URL,
};

try {
  process.env.APP_DATABASE_ENV = "development";
  process.env.PRODUCTION_DIRECT_DATABASE_URL = owner;
  process.env.PRODUCTION_DATABASE_URL = runtime;
  assert.throws(requireProductionDatabaseUrl);

  process.env.APP_DATABASE_ENV = "production";
  assert.equal(new URL(requireProductionDatabaseUrl()).hostname, project.production.host);
  assert.equal(new URL(requireProductionRuntimeUrl()).username, "fyp_runtime");
  assert.throws(requireDevelopmentDatabaseUrl);

  process.env.PRODUCTION_DIRECT_DATABASE_URL = owner.replace(project.production.host, project.development.host);
  assert.throws(requireProductionDatabaseUrl);
  process.env.PRODUCTION_DIRECT_DATABASE_URL = owner.replace(`/${project.database}?`, "/wrong_database?");
  assert.throws(requireProductionDatabaseUrl);
  process.env.PRODUCTION_DIRECT_DATABASE_URL = owner.replace(project.ownerRole, "fyp_runtime");
  assert.throws(requireProductionDatabaseUrl);
  process.env.PRODUCTION_DIRECT_DATABASE_URL = owner.replace(`${project.production.host}/`, `${project.production.host.replace(/^([^.]+)\./, "$1-pooler.")}/`);
  assert.throws(requireProductionDatabaseUrl);

  process.env.PRODUCTION_DIRECT_DATABASE_URL = owner;
  process.env.PRODUCTION_DATABASE_URL = runtime.replace(project.production.host.split(".")[0] + "-pooler", project.development.host.split(".")[0] + "-pooler");
  assert.throws(requireProductionRuntimeUrl);
  process.env.PRODUCTION_DATABASE_URL = runtime.replace(runtimePassword, "short");
  assert.throws(requireProductionRuntimeUrl);
  console.log("Production migration and runtime endpoint guards passed.");
} finally {
  for (const [key, value] of Object.entries(original)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}
