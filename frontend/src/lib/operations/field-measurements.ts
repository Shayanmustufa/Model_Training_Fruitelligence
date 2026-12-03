export const fieldMeasurements = {
  treeCount: { label: "Tree count", min: 0, max: 10_000_000, integer: true },
  irrigatedLitres: { label: "Irrigation applied (L)", min: 0, max: 1_000_000_000, integer: false },
  rainfallMm: { label: "Rainfall (mm)", min: 0, max: 10_000, integer: false },
  estimatedYieldKg: { label: "Estimated yield (kg)", min: 0, max: 1_000_000_000, integer: false },
  maturityPercent: { label: "Maturity sample (%)", min: 0, max: 100, integer: false },
  observedPestIncidencePercent: { label: "Observed pest incidence (%)", min: 0, max: 100, integer: false },
} as const;

export type MeasurementKey = keyof typeof fieldMeasurements;
export type FieldMeasurements = Partial<Record<MeasurementKey, number>>;

export const qualityMeasurements = {
  sampleCount: { label: "Fruit sampled", min: 1, max: 1_000_000, integer: true },
  defectPercent: { label: "Defects (%)", min: 0, max: 100, integer: false },
  moisturePercent: { label: "Moisture (%)", min: 0, max: 100, integer: false },
  waterActivity: { label: "Water activity (aw)", min: 0, max: 1, integer: false },
  averageFruitWeightGrams: { label: "Mean fruit weight (g)", min: 0, max: 1000, integer: false },
} as const;

export type MeasurementSpecification = { label: string; min: number; max: number; integer: boolean };
export type QualityMeasurements = Partial<Record<keyof typeof qualityMeasurements, number>>;

export function validMeasurements(values: Record<string, number | undefined>, specifications: Record<string, MeasurementSpecification> = fieldMeasurements) {
  return Object.entries(values).every(([key, value]) => {
    if (!Object.hasOwn(specifications, key) || value === undefined) return false;
    const specification = specifications[key];
    return Number.isFinite(value) && value >= specification.min && value <= specification.max &&
      (!specification.integer || Number.isInteger(value));
  });
}
