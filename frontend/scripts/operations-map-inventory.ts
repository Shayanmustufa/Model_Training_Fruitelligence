import { readFile, stat } from "node:fs/promises";
import { mapInventory } from "../src/lib/operations/inventory-mapping";

async function readJson(file: string) {
  if ((await stat(file)).size > 8_000_000) throw new Error("Inventory JSON files must be at most 8 MB.");
  return JSON.parse(await readFile(file, "utf8")) as unknown;
}

async function main() {
  const [manifestFile, dataFile, ...rest] = process.argv.slice(2);
  if (!manifestFile || !dataFile || rest.length) throw new Error("Provide a mapping manifest and a baseline or movement JSON file.");
  const [manifest, data] = await Promise.all([readJson(manifestFile), readJson(dataFile)]);
  console.log(JSON.stringify(mapInventory(manifest, data)));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Inventory mapping failed.");
  process.exitCode = 1;
});
