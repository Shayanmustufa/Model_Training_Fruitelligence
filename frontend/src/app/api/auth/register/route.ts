import { getAuth } from "@/lib/auth/server";
import { getDb } from "@/lib/db";
import { createRegistrationHandler } from "@/lib/auth/registration";

export const dynamic = "force-dynamic";
export const POST = createRegistrationHandler({ getAuth, getDb, baseURL: () => process.env.BETTER_AUTH_URL ?? "" });
