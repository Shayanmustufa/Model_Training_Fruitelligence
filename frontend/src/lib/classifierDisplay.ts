"use client";

import { useLocale, useTranslations } from "next-intl";
import type { SingleConditionRecommendation } from "@/lib/healthRecommendations";
import { classifierCountryCodes, classifierTextKeys } from "./classifierTextKeys";

/** Localize presentation only; never feed translated values into the classifier or health rules. */
export function useClassifierDisplay() {
  const t = useTranslations("ClassifierUI");
  const locale = useLocale();

  const display = (value: string | null | undefined, fallbackKey?: string): string => {
    if (!value) return "";
    const key = classifierTextKeys[value];
    if (key) return t(key);
    // Punctuation and numerical placeholders are language independent.
    if (!/[A-Za-z\u0600-\u06ff]/.test(value)) return value;
    if (fallbackKey) return t(fallbackKey);
    return t(classifierTextKeys["Unexpected error occurred."]);
  };

  const recommendationReason = (item: SingleConditionRecommendation): string => {
    // Original English recommendations retain their exact wording and punctuation.
    if (locale === "en") return item.reason;
    const condition = display(item.label);
    const separator = item.reason.indexOf(" — ");
    if (separator < 0) {
      return item.reason.startsWith("Neutral impact for ")
        ? t("neutralImpact", { condition })
        : t("recommendationUnavailable");
    }
    const canonicalReason = item.reason.slice(separator + 3).replace(/\.$/, "");
    const reasonKey = classifierTextKeys[canonicalReason];
    if (!reasonKey) return t("recommendationUnavailable");
    const status = display({
      beneficial: "Recommended",
      not_recommended: "Less Favorable",
      neutral: "Neutral",
    }[item.status]);
    return t("reasonTemplate", { status, condition, reason: t(reasonKey) });
  };

  return {
    t,
    display,
    recommendationReason,
    countryLabel: (country: string) => {
      const code = classifierCountryCodes[country];
      return code ? t(`countries.${code}`) : display("Other");
    },
    price: (value: string) => value
      .replace(/\bPKR\b/g, display("PKR"))
      .replace(/\bkg\b/g, display("kg")),
    fruitDescription: (fruit: string, confidence: number) => t("fruitDescription", {
      fruit: display(fruit, "unknownVariety"),
      confidence: confidence.toFixed(1),
    }),
  };
}
