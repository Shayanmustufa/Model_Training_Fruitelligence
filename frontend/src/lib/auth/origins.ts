/** Explicit public origins that may host this deployment's browser sessions. */
export function authOrigins(baseURL: string, additional = ""): string[] {
  const values = [baseURL, ...additional.split(",").map((value) => value.trim()).filter(Boolean)];
  if (values.length > 8) throw new Error("Too many authentication origins.");
  return [...new Set(values.map((value) => {
    const url = new URL(value);
    if (!(["https:", "http:"].includes(url.protocol)) || url.username || url.password ||
        url.pathname !== "/" || url.search || url.hash ||
        (url.protocol === "http:" && !["localhost", "127.0.0.1"].includes(url.hostname))) {
      throw new Error("Authentication origins must be HTTPS origins or local development origins.");
    }
    return url.origin;
  }))];
}
