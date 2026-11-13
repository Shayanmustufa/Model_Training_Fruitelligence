/** Configure a separate local candidate inference credential without displaying it. */
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

class SetupError extends Error {}
function requireSetting(valid: unknown, message: string): asserts valid {
  if (!valid) throw new SetupError(message);
}
function noLinks(path: string): void {
  for (let current = resolve(path); ; current = dirname(current)) {
    try {
      requireSetting(!lstatSync(current).isSymbolicLink(),
        "Candidate setup refuses symbolic links in its configuration paths.");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    if (dirname(current) === current) return;
  }
}
function localOrigin(value: string | undefined): string {
  let url: URL;
  try { url = new URL(value ?? ""); }
  catch { throw new SetupError("Candidate setup requires valid local website and receiver origins."); }
  requireSetting(["http:", "https:"].includes(url.protocol)
    && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    && !url.username && !url.password && !url.search && !url.hash && url.pathname === "/",
  "Candidate setup is restricted to loopback website and receiver origins.");
  return url.origin;
}
function fileSettings(text: string, name: string): string[] {
  const values: string[] = [];
  for (const line of text.split(/\r?\n/u)) {
    const match = /^\s*(?:export\s+)?([A-Z_]+)\s*=\s*(.*)$/u.exec(line);
    if (!match || match[1] !== name) continue;
    let value = match[2].trim();
    if (value.startsWith('"') || value.startsWith("'")) {
      const closing = value.indexOf(value[0], 1);
      requireSetting(closing >= 1 && /^\s*(?:#.*)?$/u.test(value.slice(closing + 1)),
        "An existing candidate setting is malformed; repair it before setup.");
      value = value.slice(1, closing);
    } else value = value.split("#", 1)[0].trim();
    requireSetting(value.length > 0, "An existing candidate setting is empty; repair it before setup.");
    values.push(value);
  }
  requireSetting(values.length <= 1, "Duplicate candidate settings must be resolved before setup.");
  return values;
}
async function configure(): Promise<void> {
  const frontendRoot = resolve(__dirname, "..");
  requireSetting(realpathSync(process.cwd()) === realpathSync(frontendRoot),
    "Run candidate setup from the FYP frontend directory.");
  const configPath = resolve(frontendRoot, "..", "backend", "model_workbench", ".candidate.local.json");
  const envPath = resolve(frontendRoot, ".env.local");
  noLinks(configPath);
  // Check every environment file that Next may read before loading db-common.
  for (const name of [".env", ".env.local", ".env.development", ".env.development.local", ".env.production", ".env.production.local"]) {
    noLinks(resolve(frontendRoot, name));
  }
  const { requireDevelopmentDatabaseUrl } = await import("./db-common");
  requireDevelopmentDatabaseUrl(); // Recorded development environment only; no database connection.
  localOrigin(process.env.BETTER_AUTH_URL);
  const envText = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
  const fileTokens = fileSettings(envText, "WORKBENCH_CANDIDATE_TOKEN");
  const fileUrls = fileSettings(envText, "WORKBENCH_CANDIDATE_URL");
  const tokens = [...fileTokens, ...(process.env.WORKBENCH_CANDIDATE_TOKEN ? [process.env.WORKBENCH_CANDIDATE_TOKEN] : [])];
  const urls = [...fileUrls, ...(process.env.WORKBENCH_CANDIDATE_URL ? [process.env.WORKBENCH_CANDIDATE_URL] : [])];
  const receiver = localOrigin(urls[0] ?? "http://127.0.0.1:8001");
  requireSetting(urls.every((url) => localOrigin(url) === receiver),
    "Candidate receiver settings conflict; resolve them before setup.");
  let token: string;
  const createConfig = !existsSync(configPath);
  if (!createConfig) {
    requireSetting(lstatSync(configPath).isFile() && lstatSync(configPath).size <= 4096,
      "The candidate configuration is invalid; restore its matching configuration.");
    let config: unknown;
    try { config = JSON.parse(readFileSync(configPath, "utf8")); }
    catch { throw new SetupError("The candidate configuration is invalid; restore its matching configuration."); }
    requireSetting(typeof config === "object" && config !== null && !Array.isArray(config)
      && Object.keys(config).length === 1 && "token" in config && typeof config.token === "string",
    "The candidate configuration is invalid; restore its matching configuration.");
    token = config.token;
  } else {
    requireSetting(tokens.length === 0,
      "A candidate credential already exists. Restore its matching local configuration; setup will not rotate credentials automatically.");
    token = randomBytes(32).toString("base64url");
  }
  requireSetting(/^[A-Za-z0-9_-]{32,256}$/u.test(token) && tokens.every((value) => value === token),
    "Candidate credentials are invalid or conflicting. Restore the matching configuration; setup will not rotate credentials automatically.");
  if (createConfig) {
    noLinks(configPath);
    writeFileSync(configPath, JSON.stringify({ token }, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  }
  const additions: string[] = [];
  if (!fileTokens.length) additions.push("WORKBENCH_CANDIDATE_TOKEN=" + token);
  if (!fileUrls.length) additions.push("WORKBENCH_CANDIDATE_URL=" + receiver);
  if (additions.length) {
    noLinks(envPath);
    const newline = envText.includes("\r\n") ? "\r\n" : "\n";
    appendFileSync(envPath, (envText && !envText.endsWith("\n") ? newline : "")
      + additions.join(newline) + newline, { mode: 0o600 });
  }
  console.log("Local candidate inference configuration is ready. No credentials were displayed.");
  console.log("Restart the FYP website and start the separate candidate receiver.");
}
configure().catch((error: unknown) => {
  console.error(error instanceof SetupError ? error.message
    : "Candidate setup failed. Check the recorded development environment and local file permissions.");
  process.exitCode = 1;
});
