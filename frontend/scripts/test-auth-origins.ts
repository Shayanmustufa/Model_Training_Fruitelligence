import assert from "node:assert/strict";
import { authOrigins } from "../src/lib/auth/origins";
import { assertSameOrigin } from "../src/lib/auth/http";

const canonical = "https://fyp-portfolio-git-main-distilled11.vercel.app";
const alias = "https://fyp-portfolio-zeta.vercel.app";
const previous = process.env.BETTER_AUTH_ADDITIONAL_ORIGINS;

try {
  process.env.BETTER_AUTH_ADDITIONAL_ORIGINS = alias;
  assert.deepEqual(authOrigins(canonical, alias), [canonical, alias]);
  assert.throws(() => authOrigins(canonical, "http://example.com"));
  assert.throws(() => authOrigins(canonical, "https://example.com/path"));
  assert.throws(() => authOrigins(canonical, "https://user:password@example.com"));

  const request = (url: string, origin: string) => new Request(`${url}/api/admin/settings`, {
    method: "POST", headers: { origin, "sec-fetch-site": "same-origin" },
  });
  assert.doesNotThrow(() => assertSameOrigin(request(alias, alias), canonical));
  assert.throws(() => assertSameOrigin(request(alias, canonical), canonical));
  assert.throws(() => assertSameOrigin(request("https://evil.example", "https://evil.example"), canonical));
  console.log("Production authentication origin checks passed.");
} finally {
  if (previous === undefined) delete process.env.BETTER_AUTH_ADDITIONAL_ORIGINS;
  else process.env.BETTER_AUTH_ADDITIONAL_ORIGINS = previous;
}
