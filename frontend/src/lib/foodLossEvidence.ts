export type FoodLossEvidenceId = "beforeRetail" | "atConsumption";

export interface FoodLossEvidence {
  id: FoodLossEvidenceId;
  value: number;
  unit: "percent";
  dataYear: number;
  reportYear?: number;
  titleTranslationKey: `${FoodLossEvidenceId}.title`;
  scopeTranslationKey: `${FoodLossEvidenceId}.scope`;
  sourceTranslationKey: `${FoodLossEvidenceId}.source`;
  sourceName: string;
  sourceUrl: string;
  householdShare?: number;
}

// Static context figures with different denominators, not project impact metrics.
export const foodLossEvidence: readonly FoodLossEvidence[] = [
  {
    id: "beforeRetail",
    value: 25.4,
    unit: "percent",
    dataYear: 2023,
    titleTranslationKey: "beforeRetail.title",
    scopeTranslationKey: "beforeRetail.scope",
    sourceTranslationKey: "beforeRetail.source",
    sourceName: "FAO Food Loss Index",
    sourceUrl: "https://www.fao.org/sustainable-development-goals-data-portal/data/indicators/1231-global-food-losses/en",
  },
  {
    id: "atConsumption",
    value: 19,
    unit: "percent",
    dataYear: 2022,
    reportYear: 2024,
    titleTranslationKey: "atConsumption.title",
    scopeTranslationKey: "atConsumption.scope",
    sourceTranslationKey: "atConsumption.source",
    sourceName: "UNEP Food Waste Index Report 2024",
    sourceUrl: "https://www.unep.org/resources/publication/food-waste-index-report-2024",
    householdShare: 60,
  },
];
