/**
 * useStageStatus — thin read-only hook that maps classifier state props
 * into a single `StageStatus` discriminated union.
 *
 * IMPORTANT: this hook does NOT own any state. It only derives a status value
 * from state that already lives in `AIClassifierDemo`. Pass the relevant
 * booleans in and it returns the mapped status + a data-status string suitable
 * for putting on the stage root element.
 *
 * Status values (Phase B animation targets):
 *   idle       — nothing uploaded yet
 *   dragover   — user is dragging a file over the dropzone
 *   preview    — image loaded, not yet classified
 *   scanning   — classification in-flight
 *   result     — classification succeeded, confidence >= threshold
 *   lowconf    — classification succeeded but confidence below threshold (future)
 *   error      — network / server error
 *
 * The low-confidence threshold is set to NON_DATE_CONFIDENCE_THRESHOLD (45 %)
 * which is already defined and used in AIClassifierDemo.tsx.
 */

export type StageStatus =
  | "idle"
  | "dragover"
  | "preview"
  | "scanning"
  | "result"
  | "lowconf"
  | "error";

export interface StageStatusInput {
  /** User is hovering a file over the dropzone */
  isDragOver: boolean;
  /** A valid image has been uploaded but not yet scanned */
  hasImage: boolean;
  /** Classification API call in flight */
  scanning: boolean;
  /** Classification succeeded and a result is available */
  scanCompleted: boolean;
  /** Classification succeeded with low confidence */
  isLowConf?: boolean;
  /** An API or validation error occurred */
  hasError: boolean;
}

/**
 * Derives a `StageStatus` from the current classifier state.
 * Priority order: scanning > error > result > lowconf > preview > dragover > idle
 */
export function deriveStageStatus(input: StageStatusInput): StageStatus {
  const { isDragOver, hasImage, scanning, scanCompleted, isLowConf, hasError } =
    input;

  if (scanning) return "scanning";
  if (hasError) return "error";
  if (scanCompleted && isLowConf) return "lowconf";
  if (scanCompleted) return "result";
  if (hasImage) return "preview";
  if (isDragOver) return "dragover";
  return "idle";
}

/**
 * React hook version — call inside a component and pass the reactive state.
 * Returns `{ status, dataStatus }` where `dataStatus` is ready to spread
 * onto a DOM element as `data-status={dataStatus}`.
 */
export function useStageStatus(input: StageStatusInput): {
  status: StageStatus;
  dataStatus: StageStatus;
} {
  const status = deriveStageStatus(input);
  return { status, dataStatus: status };
}
