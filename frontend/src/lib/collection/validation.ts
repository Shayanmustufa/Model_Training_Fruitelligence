import { createHash } from "node:crypto";

export const QUESTIONNAIRE_VERSION = "health-v1";
export const NEWSLETTER_CONSENT_VERSION = "newsletter-v1";
export const RETENTION_DAYS = 180;

export type Answer = "yes" | "no" | "not_sure" | null;
export type ProfileInput = {
  country: string | null;
  diabetes: Answer;
  hypertension: Answer;
  anemia: Answer;
  constipation: Answer;
  weightManagement: Answer;
};

export class CollectionError extends Error {
  constructor(public readonly code: string, public readonly status = 400) { super(code); }
}

export function normalizeEmail(value: unknown): string {
  if (typeof value !== "string") throw new CollectionError("INVALID_EMAIL");
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) throw new CollectionError("INVALID_EMAIL");
  return email;
}

export function readProfileInput(value: unknown): ProfileInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new CollectionError("INVALID_PROFILE");
  const body = value as Record<string, unknown>;
  const answers = body.raw_answers;
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) throw new CollectionError("RAW_ANSWERS_REQUIRED");
  const original = answers as Record<string, unknown>;
  const answer = (key: string): Answer => {
    const item = original[key];
    if (item === undefined || item === null) return null;
    if (item === "yes" || item === "no" || item === "not_sure") return item;
    throw new CollectionError("INVALID_PROFILE");
  };
  const country = body.country === undefined || body.country === null || body.country === "" ? null : body.country;
  if (country !== null && (typeof country !== "string" || country.length > 100)) throw new CollectionError("INVALID_PROFILE");
  return {
    country: country === null ? null : country.trim(),
    diabetes: answer("diabetes"), hypertension: answer("hypertension"), anemia: answer("anemia"),
    constipation: answer("constipation"), weightManagement: answer("weight_management"),
  };
}

export function profileResponse(profile: ProfileInput | null, saved: boolean, account = false) {
  if (!profile) return { exists: false, saved, account };
  return {
    exists: true, saved, account, country: profile.country ?? "",
    diabetes: profile.diabetes === "yes", hypertension: profile.hypertension === "yes",
    anemia: profile.anemia === "yes", constipation: profile.constipation === "yes",
    weight_management: profile.weightManagement === "yes",
    raw_answers: {
      diabetes: profile.diabetes, hypertension: profile.hypertension, anemia: profile.anemia,
      constipation: profile.constipation, weight_management: profile.weightManagement,
    },
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
export function scanMetadata(form: FormData): { requestId: string; captureMode: "upload" | "camera" } | null {
  if (form.get("storage_consent") === "false") return null;
  const id = form.get("request_id");
  const mode = form.get("capture_mode");
  if (id === null && mode === null) return null; // Automatic live loop and old clients never persist.
  if (typeof id !== "string" || !UUID.test(id) || (mode !== "upload" && mode !== "camera")) throw new CollectionError("INVALID_SCAN_METADATA");
  return { requestId: id.toLowerCase(), captureMode: mode };
}

export function predictionForStorage(value: unknown): { outcome: "accepted" | "unrecognized"; fruitType: string; variety: string | null; confidence: number | null } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  if (typeof data.error === "string" && data.error !== "non_date") return null; // Transport or backend errors are excluded.
  if (typeof data.is_date !== "boolean" && typeof data.variety !== "string" && data.error !== "non_date") return null;
  const accepted = data.is_date !== false && typeof data.variety === "string" && data.variety.trim().length > 0;
  const fruitType = accepted ? (typeof data.fruit_type === "string" && data.fruit_type.trim() ? data.fruit_type.trim() : "date") : "unknown";
  const confidence = typeof data.confidence === "number" && Number.isFinite(data.confidence) && data.confidence >= 0 && data.confidence <= 100 ? data.confidence : null;
  return { outcome: accepted ? "accepted" : "unrecognized", fruitType: fruitType.slice(0, 100), variety: accepted ? (data.variety as string).trim().slice(0, 100) : null, confidence };
}

export function guestTokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function validGuestToken(value: string | null): value is string {
  return !!value && /^[a-f0-9]{64}$/u.test(value);
}

export function retentionCutoff(now: Date): Date {
  return new Date(now.getTime() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
}
