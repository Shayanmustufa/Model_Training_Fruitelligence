import "server-only";

export class BackendConfigurationError extends Error {
  constructor() {
    super("The AI backend is not configured. Please contact the site administrator.");
    this.name = "BackendConfigurationError";
  }
}

/** Server-only backend configuration. Never expose this URL to the browser. */
export function getBackendBaseUrl(): string {
  const configured = process.env.CLASSIFY_API_URL?.trim();
  if (!configured && process.env.VERCEL === "1") throw new BackendConfigurationError();
  try {
    const url = new URL(configured || "http://localhost:8000");
    const hostname = url.hostname.toLowerCase();
    const loopback = hostname === "localhost" || hostname.endsWith(".localhost") ||
      hostname === "[::1]" || hostname === "0.0.0.0" || hostname.startsWith("127.");
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
        url.search || url.hash || (process.env.VERCEL === "1" && loopback)) {
      throw new BackendConfigurationError();
    }
    return url.toString().replace(/\/+$/, "");
  } catch {
    throw new BackendConfigurationError();
  }
}
