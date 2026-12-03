import { fieldMeasurements, qualityMeasurements, validMeasurements, type MeasurementSpecification, type FieldMeasurements as Values, type QualityMeasurements } from "@/lib/operations/field-measurements";
import styles from "./operations.module.css";

function readMeasurements<K extends string>(data: FormData, specs: Record<K, MeasurementSpecification>) {
  const measurements: Partial<Record<K, number>> = {};
  for (const key of Object.keys(specs) as K[]) {
    const raw = String(data.get(`measurement-${key}`) ?? "").trim();
    if (raw) measurements[key] = Number(raw);
  }
  if (!validMeasurements(measurements, specs)) throw new Error("Enter measurements within their stated units and ranges.");
  return Object.keys(measurements).length ? { measurements } : {};
}

export function readFieldMeasurements(data: FormData) { return readMeasurements(data, fieldMeasurements); }
export function readQualityMeasurements(data: FormData) { return readMeasurements(data, qualityMeasurements); }

function MeasurementInputs({ title, specs }: { title: string; specs: Record<string, MeasurementSpecification> }) {
  return <details><summary>{title}</summary>
    <fieldset className={styles.evidenceGroup}><legend>Optional measurements</legend>
      {Object.entries(specs).map(([key, item]) =>
        <label key={key}>{item.label}<input type="number" name={`measurement-${key}`} min={item.min} max={item.max} step={item.integer ? 1 : "any"} /></label>)}
    </fieldset>
  </details>;
}

function MeasurementSummary({ values, specs }: { values: Record<string, number | undefined>; specs: Record<string, MeasurementSpecification> }) {
  return <ul className={styles.list}>{Object.entries(specs).map(([key, spec]) => values[key] !== undefined &&
    <li key={key}>{spec.label} · {values[key]}</li>)}</ul>;
}

export function FieldMeasurementInputs() {
  return <MeasurementInputs title="Record measured field conditions" specs={fieldMeasurements} />;
}

export function QualityMeasurementInputs() {
  return <MeasurementInputs title="Record quality measurements" specs={qualityMeasurements} />;
}

export function FieldMeasurementSummary({ values }: { values: Values }) {
  return <MeasurementSummary values={values} specs={fieldMeasurements} />;
}

export function QualityMeasurementSummary({ values }: { values: QualityMeasurements }) {
  return <MeasurementSummary values={values} specs={qualityMeasurements} />;
}
