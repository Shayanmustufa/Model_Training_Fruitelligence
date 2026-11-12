/** Schema generation only: this configuration is never mounted as an auth endpoint. */
import { randomBytes } from "node:crypto";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { twoFactor, username } from "better-auth/plugins";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// No query is executed by the schema generator; no real credentials are needed.
export const auth = betterAuth({
  appName: "Agrovisoon FYP",
  secret: randomBytes(32).toString("hex"),
  baseURL: "http://localhost:3000",
  database: drizzleAdapter(drizzle(new Pool()), { provider: "pg" }),
  emailAndPassword: { enabled: true, requireEmailVerification: true },
  rateLimit: { enabled: true, storage: "database" },
  session: {
    expiresIn: 60 * 60 * 8,
    disableSessionRefresh: true,
    additionalFields: {
      adminMfaVerifiedAt: { type: "date", required: false, input: false },
      adminLastSeenAt: { type: "date", required: false, input: false },
    },
  },
  plugins: [twoFactor(), username({ immutableUsername: true })],
});
