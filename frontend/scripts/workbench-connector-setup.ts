/** Provision one local outbound connector without exposing its raw credential. */
import { createHash, randomBytes } from "node:crypto";
import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { requireDevelopmentDatabaseUrl } from "./db-common";

class SetupError extends Error {}
const requireSetting = (valid: unknown, message: string): void => {
  if (!valid) throw new SetupError(message);
};

function noLinks(path: string): void {
  for (let current = resolve(path); ; current = dirname(current)) {
    // existsSync is false for broken symbolic links; lstat still finds them.
    try {
      requireSetting(!lstatSync(current).isSymbolicLink(),
        "Connector setup refuses symbolic links in its configuration paths.");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    if (dirname(current) === current) break;
  }
}

function localOrigin(value: string | undefined): string {
  let origin: URL;
  try { origin = new URL(value ?? ""); }
  catch { throw new SetupError("Set BETTER_AUTH_URL to the local FYP website origin before connector setup."); }
  requireSetting(["http:", "https:"].includes(origin.protocol)
    && ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)
    && !origin.username && !origin.password && !origin.search && !origin.hash
    && origin.pathname === "/",
  "Connector setup is restricted to a loopback FYP website origin.");
  return origin.origin;
}

function hashesInEnvironmentFile(text: string): string[] {
  const hashes: string[] = [];
  for (const line of text.split(/\r?\n/u)) {
    const match = /^\s*(?:export\s+)?WORKBENCH_CONNECTOR_TOKEN_HASH\s*=\s*(.*)$/u.exec(line);
    if (!match) continue;
    let value = match[1].trim();
    if (value.startsWith('"') || value.startsWith("'")) {
      const quote = value[0];
      const closing = value.indexOf(quote, 1);
      requireSetting(closing >= 1 && /^\s*(?:#.*)?$/u.test(value.slice(closing + 1)),
        "The existing connector verifier setting is malformed; repair it before setup.");
      value = value.slice(1, closing);
    } else {
      value = value.split("#", 1)[0].trim();
    }
    if (value.trim()) hashes.push(value.trim());
  }
  return hashes;
}

function configure(): void {
  // This only validates the recorded branch and environment; it opens no
  // database connection and never changes database credentials or schema.
  requireDevelopmentDatabaseUrl();
  const frontendRoot = resolve(__dirname, "..");
  const repoRoot = resolve(frontendRoot, "..");
  requireSetting(realpathSync(process.cwd()) === realpathSync(frontendRoot),
    "Run connector setup from the FYP frontend directory.");
  const configDir = resolve(repoRoot, "backend", "model_workbench");
  const configPath = resolve(configDir, ".connector.local.json");
  const envPath = resolve(frontendRoot, ".env.local");
  noLinks(configPath);
  noLinks(envPath);
  const appUrl = localOrigin(process.env.BETTER_AUTH_URL);
  const envText = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
  const existingHashes = hashesInEnvironmentFile(envText);
  const processHash = process.env.WORKBENCH_CONNECTOR_TOKEN_HASH?.trim();
  if (processHash) existingHashes.push(processHash);
  requireSetting(existingHashes.every((hash) => /^[a-f0-9]{64}$/u.test(hash)),
    "The existing connector verifier setting is malformed; repair it before setup.");

  let token: string;
  let needsConfig = false;
  if (existsSync(configPath)) {
    requireSetting(lstatSync(configPath).isFile() && lstatSync(configPath).size <= 4096,
      "The local connector configuration is invalid; restore the matching configuration before setup.");
    let config: unknown;
    try { config = JSON.parse(readFileSync(configPath, "utf8")); }
    catch { throw new SetupError("The local connector configuration is invalid; restore the matching configuration before setup."); }
    requireSetting(typeof config === "object" && config !== null && !Array.isArray(config),
      "The local connector configuration is invalid; restore the matching configuration before setup.");
    const settings = config as Record<string, unknown>;
    requireSetting(Object.keys(settings).every((key) => ["appUrl", "token", "dataDir"].includes(key))
      && Object.values(settings).every((value) => typeof value === "string" && value.length > 0)
      && typeof settings.token === "string" && settings.token.length >= 32 && !/\s/u.test(settings.token)
      && typeof settings.appUrl === "string" && localOrigin(settings.appUrl) === appUrl,
    "The local connector configuration does not match this local website; restore the matching configuration before setup.");
    token = settings.token as string;
  } else {
    requireSetting(existingHashes.length === 0,
      "A connector verifier already exists. Restore its matching local connector configuration; setup will not rotate credentials automatically.");
    token = randomBytes(32).toString("base64url");
    needsConfig = true;
  }
  const verifier = createHash("sha256").update(token).digest("hex");
  requireSetting(existingHashes.every((hash) => hash === verifier),
    "The existing connector verifier does not match the local configuration. Restore the matching configuration; setup will not rotate credentials automatically.");

  if (needsConfig) {
    mkdirSync(configDir, { recursive: true });
    noLinks(configPath);
    writeFileSync(configPath, JSON.stringify({ appUrl, token }, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  }
  if (hashesInEnvironmentFile(envText).length === 0) {
    const newline = envText.includes("\r\n") ? "\r\n" : "\n";
    const separator = envText.length > 0 && !envText.endsWith("\n") ? newline : "";
    // Append without changing or reserializing any existing environment lines.
    appendFileSync(envPath, separator + "WORKBENCH_CONNECTOR_TOKEN_HASH=" + verifier + newline, { mode: 0o600 });
  }
  console.log("Local connector configuration is ready. The website stores only its credential verifier.");
  console.log("Restart the FYP website, then run: python backend/model_workbench/connector.py");
}

try { configure(); }
catch (error) {
  console.error(error instanceof SetupError ? error.message
    : "Connector setup failed. Check the recorded development environment and local file permissions.");
  process.exitCode = 1;
}
