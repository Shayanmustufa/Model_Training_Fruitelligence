import { eq } from "drizzle-orm";
import { body, failure, json } from "@/lib/auth/route-utils";
import { getDb } from "@/lib/db";
import { subscribers } from "@/lib/db/schema";
import { CollectionError, NEWSLETTER_CONSENT_VERSION, normalizeEmail } from "@/lib/collection/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const input = await body(request);
    const email = normalizeEmail(input.email);
    const db = getDb();
    const [changed] = await db.insert(subscribers).values({ email, source: "website-footer", consentVersion: NEWSLETTER_CONSENT_VERSION })
      .onConflictDoUpdate({ target: subscribers.email, set: { status: "subscribed", consentVersion: NEWSLETTER_CONSENT_VERSION }, where: eq(subscribers.status, "unsubscribed") })
      .returning({ subscribedAt: subscribers.subscribedAt });
    const record = changed ?? (await db.select({ subscribedAt: subscribers.subscribedAt }).from(subscribers).where(eq(subscribers.email, email)).limit(1))[0];
    // The original subscribed_at is deliberately unchanged when a previous subscriber re-subscribes.
    // Google Sheets is a notification only. A failure cannot change the committed database save.
    const webhook = process.env.GOOGLE_SHEET_WEBHOOK_URL;
    if (changed && webhook) {
      try {
        await fetch(webhook, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({ email, timestamp: record.subscribedAt.toISOString(), source: "Website Footer Newsletter" }),
          redirect: "follow", signal: AbortSignal.timeout(10_000) });
      } catch { console.error("Subscriber notification failed."); }
    }
    return json({ success: true, email, subscribedAt: record?.subscribedAt?.toISOString() ?? null });
  } catch (error) {
    if (error instanceof CollectionError) return json({ success: false, code: error.code }, error.status);
    return failure(error);
  }
}
