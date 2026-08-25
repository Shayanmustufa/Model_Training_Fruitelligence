/**
 * healthRecommendations.ts
 *
 * Lookup table and utility functions for generating personalized health
 * recommendations after a date variety is classified.
 *
 * Mappings and nutritional justifications are derived directly from:
 *   Dates info/FYP-Work.docx (Final Health Problem → Date Mapping & Master Mapping)
 */

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface UserProfile {
  exists: boolean;
  country?: string;
  diabetes?: boolean;
  hypertension?: boolean;
  anemia?: boolean;
  constipation?: boolean;
  weight_management?: boolean;
}

export type RecommendationStatus = "beneficial" | "not_recommended" | "neutral";

export interface RecommendationResult {
  status: RecommendationStatus;
  reason: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Condition Rules (FYP-Work.docx Master Mapping)
// ─────────────────────────────────────────────────────────────────────────────

interface ConditionRule {
  label: string;              // Human-readable condition name
  beneficial: string[];       // Varieties classified as Favorable (🟢)
  not_recommended: string[];  // Varieties classified as Less Favorable (🔴)
  neutral: string[];          // Varieties classified as Neutral (⚪)
  beneficial_reason: string;  // Nutritional justification for favorable
  avoid_reason: string;       // Nutritional justification for less favorable
  neutral_reason?: string;    // Nutritional justification for neutral
}

export const HEALTH_RULES: Record<
  keyof Omit<UserProfile, "exists" | "country">,
  ConditionRule
> = {
  diabetes: {
    label: "Diabetes / Blood-Glucose Management",
    beneficial: ["Zahedi"],
    not_recommended: ["Ajwa", "Amber", "Kalmi", "Mabroom", "Mazafati", "Rabbi", "Sagai"],
    neutral: [],
    beneficial_reason:
      "lower total sugar and carbohydrate profile, making it the most suitable choice for blood-glucose regulation",
    avoid_reason:
      "high in total sugars and carbohydrates — consume with portion control to prevent glucose spikes",
  },
  hypertension: {
    label: "High Blood Pressure (Hypertension)",
    beneficial: ["Sagai", "Amber"],
    not_recommended: ["Ajwa", "Kalmi"],
    neutral: ["Mabroom", "Mazafati", "Zahedi", "Rabbi"],
    beneficial_reason:
      "rich in potassium and low in sodium, supporting healthy blood pressure regulation",
    avoid_reason:
      "higher sodium concentration or less optimal potassium-to-sodium ratio for blood pressure",
    neutral_reason:
      "moderate electrolyte balance with no specific blood pressure concern",
  },
  anemia: {
    label: "Iron-Deficiency Anemia",
    beneficial: ["Sagai", "Zahedi", "Amber", "Kalmi", "Mabroom", "Mazafati"],
    not_recommended: ["Ajwa", "Rabbi"],
    neutral: [],
    beneficial_reason:
      "good dietary iron content to support hemoglobin and red blood cell production",
    avoid_reason:
      "lower iron content relative to other date varieties",
  },
  constipation: {
    label: "Constipation / Inadequate Fiber",
    beneficial: ["Sagai", "Zahedi", "Ajwa", "Amber", "Mabroom", "Mazafati"],
    not_recommended: ["Kalmi", "Rabbi"],
    neutral: [],
    beneficial_reason:
      "high dietary fiber content promotes healthy digestion and regular bowel movements",
    avoid_reason:
      "lower dietary fiber content compared to other varieties",
  },
  weight_management: {
    label: "Weight Management",
    beneficial: ["Mazafati"],
    not_recommended: ["Ajwa", "Amber", "Kalmi", "Sagai", "Zahedi", "Rabbi"],
    neutral: ["Mabroom"],
    beneficial_reason:
      "lowest caloric and carbohydrate density on a fresh-weight basis, optimal for calorie control",
    avoid_reason:
      "higher calorie and carbohydrate density — consume in smaller portions when managing weight",
    neutral_reason:
      "moderate calorie and sugar profile for weight management",
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Recommendation Engine
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Given a classified variety name and the user's saved health profile,
 * return a recommendation status and a concise nutritional reason string.
 *
 * Priority order:
 * 1. Contraindications (not_recommended / 🔴)
 * 2. Beneficial recommendations (beneficial / 🟢)
 * 3. Neutral feedback (neutral / ⚪)
 */
export function getRecommendation(
  variety: string,
  profile: UserProfile | null
): RecommendationResult {
  if (!profile || !profile.exists) {
    return {
      status: "neutral",
      reason: "Add your health profile for personalised feedback on this date variety.",
    };
  }

  const conditionKeys: Array<keyof typeof HEALTH_RULES> = [
    "diabetes",
    "hypertension",
    "anemia",
    "constipation",
    "weight_management",
  ];

  // 1. Check for contraindications (Less Favorable) first
  for (const key of conditionKeys) {
    if (profile[key]) {
      const rule = HEALTH_RULES[key];
      if (rule.not_recommended.includes(variety)) {
        return {
          status: "not_recommended",
          reason: `Less favorable for ${rule.label.toLowerCase()} — ${rule.avoid_reason}.`,
        };
      }
    }
  }

  // 2. Check for beneficial matches (Favorable)
  for (const key of conditionKeys) {
    if (profile[key]) {
      const rule = HEALTH_RULES[key];
      if (rule.beneficial.includes(variety)) {
        return {
          status: "beneficial",
          reason: `Recommended for ${rule.label.toLowerCase()} — ${rule.beneficial_reason}.`,
        };
      }
    }
  }

  // 3. Check for neutral matches with a specific condition note
  for (const key of conditionKeys) {
    if (profile[key]) {
      const rule = HEALTH_RULES[key];
      if (rule.neutral.includes(variety) && rule.neutral_reason) {
        return {
          status: "neutral",
          reason: `Neutral for ${rule.label.toLowerCase()} — ${rule.neutral_reason}.`,
        };
      }
    }
  }

  // 4. Default neutral when profile is set but no active conditions apply
  return {
    status: "neutral",
    reason: "No specific health concerns found for this variety based on your selected profile.",
  };
}
