import { readFile, stat } from "node:fs/promises";
import { Client } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { reviewedRules } from "../src/lib/operations/assurance-contract";
import { publishReviewedRules } from "../src/lib/operations/rule-publishing";
import { databaseUrl, reportDatabaseError, requireDevelopmentDatabaseUrl, requireProductionDatabaseUrl } from "./db-common";

async function main() {
  const [file, ...args] = process.argv.slice(2);
  const replacement = args.find(item => item.startsWith("--supersedes="));
  const supersedes = replacement?.slice("--supersedes=".length);
  const options = args.filter(item => item !== replacement);
  if (!file || options.some(option => option !== "--apply" && option !== "--production")) {
    throw new Error("Usage: npm run operations:publish-rules -- <file> [--supersedes=version] [--apply] [--production]");
  }
  if ((await stat(file)).size > 2_000_000) throw new Error("Rule files must be at most 2 MB.");
  const input = reviewedRules.safeParse(JSON.parse(await readFile(file, "utf8")));
  if (!input.success) {
    for (const issue of input.error.issues.slice(0, 12)) console.error(`${issue.path.join(".") || "rules"}: ${issue.message}`);
    process.exitCode = 1;
    return;
  }
  const rules = input.data;
  if (replacement && (!supersedes || !/^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/.test(supersedes) || supersedes === rules.version))
    throw new Error("Provide a different existing rule version to supersede.");
  for (const rule of [...rules.coverage, ...rules.origin, ...rules.destination, ...rules.pic]) {
    const source = new URL(rule.source);
    if (source.protocol !== "https:" || source.username || source.password || source.hostname.endsWith(".test")) {
      throw new Error("Published rules require HTTPS source references.");
    }
  }
  if (rules.reviewBy < new Date().toISOString().slice(0, 10)) throw new Error("The rule version has passed its review date.");
  if (!options.includes("--apply")) {
    console.log(`Verified structure for ${rules.version}: ${rules.coverage.length} coverage record(s), ${rules.origin.length} origin rule(s), ${rules.destination.length} destination rule(s), ${rules.pic.length} PIC notice(s).`);
    if (supersedes) console.log(`Requested replacement of ${supersedes}. Database state will be checked when applying.`);
    return;
  }
  const production = options.includes("--production");
  const connectionString = production ? requireProductionDatabaseUrl() : requireDevelopmentDatabaseUrl();
  if (decodeURIComponent(databaseUrl(connectionString).username) === "fyp_runtime") throw new Error("Publishing requires the database owner.");
  const client = new Client({ connectionString, connectionTimeoutMillis: 10_000, statement_timeout: 15_000 });
  await client.connect();
  try {
    await publishReviewedRules(drizzle(client), rules, supersedes);
    console.log(supersedes ? `Published ${rules.version} and retired ${supersedes}.` : `Published rule version ${rules.version}.`);
  } finally { await client.end(); }
}

main().catch((error: unknown) => reportDatabaseError("Operations rule publishing", error));
