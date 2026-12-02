import type { UserProfile } from "@/lib/healthRecommendations";

export const HEALTH_PROFILE_STORAGE_KEY = "fruitelligence_health_profile";
export const HEALTH_ANSWER_KEYS = ["diabetes", "hypertension", "anemia", "constipation", "weight_management"] as const;
export type HealthAnswerKey = typeof HEALTH_ANSWER_KEYS[number];
export type HealthAnswer = "yes" | "no" | "not_sure";
export type HealthAnswers = Record<HealthAnswerKey, HealthAnswer>;

export interface StoredHealthProfile extends UserProfile {
  version: 1;
  exists: true;
  country: string;
  raw_answers: HealthAnswers;
}

export const defaultHealthAnswers = (): HealthAnswers => ({
  diabetes: "no",
  hypertension: "no",
  anemia: "no",
  constipation: "no",
  weight_management: "no",
});

export function createHealthProfile(country: string, answers: HealthAnswers): StoredHealthProfile {
  return {
    version: 1,
    exists: true,
    country,
    raw_answers: { ...answers },
    diabetes: answers.diabetes === "yes",
    hypertension: answers.hypertension === "yes",
    anemia: answers.anemia === "yes",
    constipation: answers.constipation === "yes",
    weight_management: answers.weight_management === "yes",
  };
}

function isStoredProfile(value: unknown): value is StoredHealthProfile {
  if (!value || typeof value !== "object") return false;
  const profile = value as Record<string, unknown>;
  if (profile.version !== 1 || profile.exists !== true || typeof profile.country !== "string") return false;
  if (!profile.raw_answers || typeof profile.raw_answers !== "object") return false;
  const answers = profile.raw_answers as Record<string, unknown>;
  return HEALTH_ANSWER_KEYS.every((key) =>
    (answers[key] === "yes" || answers[key] === "no" || answers[key] === "not_sure") &&
    profile[key] === (answers[key] === "yes")
  );
}

export function loadHealthProfile(): StoredHealthProfile | null {
  try {
    const raw = window.localStorage.getItem(HEALTH_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      window.localStorage.removeItem(HEALTH_PROFILE_STORAGE_KEY);
      return null;
    }
    if (isStoredProfile(parsed)) return parsed;
    window.localStorage.removeItem(HEALTH_PROFILE_STORAGE_KEY);
  } catch {
    // Storage can be unavailable or contain invalid JSON. Treat either as unset.
  }
  return null;
}

export function saveHealthProfile(profile: StoredHealthProfile): void {
  window.localStorage.setItem(HEALTH_PROFILE_STORAGE_KEY, JSON.stringify(profile));
}

export function removeHealthProfile(): void {
  window.localStorage.removeItem(HEALTH_PROFILE_STORAGE_KEY);
}
