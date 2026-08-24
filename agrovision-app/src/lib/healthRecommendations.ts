/**
 * healthRecommendations.ts
 *
 * Pure lookup table + utility function for generating a personalized
 * single-line health recommendation after a date is classified.
 *
 * Rules are based on the nutritional data from:
 *   Fruitelligence_Final_Nutritional_Table.xlsx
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
  digestive_issues?: boolean;
  heart_disease?: boolean;
  kidney_disease?: boolean;
  obesity?: boolean;
}

export type RecommendationStatus = "beneficial" | "not_recommended" | "neutral";

export interface RecommendationResult {
  status: RecommendationStatus;
  reason: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Rules
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Each rule: if the user has this condition AND the classified variety is in
 * 'beneficial' list → show green banner.
 * If in 'not_recommended' list → show red banner.
 * If in neither → no banner for this condition.
 */
interface ConditionRule {
  label: string;              // human-readable condition name
  beneficial: string[];       // variety names that are beneficial
  not_recommended: string[];  // variety names to avoid
  beneficial_reason: string;  // short nutritional reason
  avoid_reason: string;       // short nutritional reason
}

const HEALTH_RULES: Record<string, ConditionRule> = {
  diabetes: {
    label: "Diabetes",
    beneficial: [],
    not_recommended: ["Amber", "Rabbi", "Sagai"],
    beneficial_reason: "",
    avoid_reason: "very high total sugars (78–80 g) — consume with caution",
  },
  hypertension: {
    label: "Hypertension",
    beneficial: ["Mazafati", "Zahedi", "Mabroom"],
    not_recommended: ["Mazafati", "Zahedi"], // high sodium varieties flagged separately below
    beneficial_reason: "high potassium (943–966 mg) supports healthy blood pressure",
    avoid_reason: "elevated sodium (129–135 mg) may raise blood pressure",
  },
  anemia: {
    label: "Anemia",
    beneficial: ["Zahedi", "Mazafati", "Sagai"],
    not_recommended: [],
    beneficial_reason: "rich in iron (1–3 mg per 100 g) to support red blood cell production",
    avoid_reason: "",
  },
  digestive_issues: {
    label: "Digestive Issues",
    beneficial: ["Zahedi", "Sagai", "Ajwa"],
    not_recommended: [],
    beneficial_reason: "high dietary fiber (8–12 g) aids digestion and gut health",
    avoid_reason: "",
  },
  heart_disease: {
    label: "Heart Disease",
    beneficial: ["Ajwa", "Amber", "Kalmi"],
    not_recommended: [],
    beneficial_reason: "very low fat (0.12–0.51 g) and traditionally associated with heart health",
    avoid_reason: "",
  },
  kidney_disease: {
    label: "Kidney Disease",
    beneficial: [],
    not_recommended: ["Mazafati", "Zahedi"],
    beneficial_reason: "",
    avoid_reason: "very high potassium (943–966 mg) and sodium (129–135 mg) can stress kidneys",
  },
  obesity: {
    label: "Weight Management",
    beneficial: ["Ajwa", "Kalmi"],
    not_recommended: ["Zahedi", "Rabbi"],
    beneficial_reason: "lower fat and moderate calorie content (277–282 kcal) compared to other varieties",
    avoid_reason: "higher calorie density (314–323 kcal) — less suitable for weight management",
  },
};

// Sodium-specifically: Mazafati (129 mg) and Zahedi (135 mg) are high-sodium,
// so for hypertension they're actually NOT recommended despite high potassium.
// Override: remove them from beneficial and keep in not_recommended for hypertension.
HEALTH_RULES.hypertension.beneficial = ["Mabroom", "Sagai", "Kalmi", "Rabbi"];

// ─────────────────────────────────────────────────────────────────────────────
// Main function
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Given a classified variety name and the user's saved health profile,
 * return a recommendation status and a short reason string.
 *
 * Priority: not_recommended > beneficial > neutral
 * (A contraindication always wins over a benefit.)
 */
export function getRecommendation(
  variety: string,
  profile: UserProfile | null
): RecommendationResult {
  if (!profile || !profile.exists) {
    return {
      status: "neutral",
      reason:
        "Add your health profile for personalised feedback on this date variety.",
    };
  }

  const profileKeys: Array<keyof typeof HEALTH_RULES> = [
    "diabetes",
    "hypertension",
    "anemia",
    "digestive_issues",
    "heart_disease",
    "kidney_disease",
    "obesity",
  ];

  // Check for contraindications first
  for (const key of profileKeys) {
    const conditionActive = profile[key as keyof UserProfile] as boolean | undefined;
    if (!conditionActive) continue;

    const rule = HEALTH_RULES[key];
    if (rule.not_recommended.includes(variety)) {
      return {
        status: "not_recommended",
        reason: `Less beneficial for ${rule.label.toLowerCase()} — ${rule.avoid_reason}.`,
      };
    }
  }

  // Then check for benefits
  for (const key of profileKeys) {
    const conditionActive = profile[key as keyof UserProfile] as boolean | undefined;
    if (!conditionActive) continue;

    const rule = HEALTH_RULES[key];
    if (rule.beneficial.includes(variety)) {
      return {
        status: "beneficial",
        reason: `Recommended for ${rule.label.toLowerCase()} — ${rule.beneficial_reason}.`,
      };
    }
  }

  // No active condition matched this variety
  return {
    status: "neutral",
    reason: "No specific health concerns found for this variety based on your profile.",
  };
}
