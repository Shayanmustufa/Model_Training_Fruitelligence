"use client";

/**
 * useDateDetector
 *
 * Browser-side YOLO ONNX detection hook (onnxruntime-web, single-threaded WASM).
 *
 * - Loads `public/models/date-detector.onnx` lazily when `active` becomes true.
 * - If the model is missing or ORT fails, sets `usingFallback=true` and emits
 *   `onBoxes([])` once; the panel owns the mock overlay drawing.
 * - Always reports AT MOST ONE box (the most confident plausible one).
 * - A box must persist `minStableFrames` frames before it is shown, and is
 *   cleared (onBoxes([])) after `lingerMs` with no detection.
 * - No React state updates per frame; only detectionMs (throttled).
 *
 * Only dependencies: react, onnxruntime-web.
 */

import { useEffect, useRef, useState } from "react";
import type { InferenceSession, Tensor } from "onnxruntime-web";

export interface DetectionBox {
  /** Coordinates in DISPLAYED video-element pixel space */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  confidence: number;
  label: string;
}

type ObjectFit = "cover" | "contain" | "fill";

export interface UseDateDetectorOptions {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  /** Loop runs only when active=true */
  active: boolean;
  /** Default 0.65 */
  confidenceThreshold?: number;
  /** Must match the CSS object-fit on the <video>. Default "cover". */
  objectFit?: ObjectFit;
  /** Index of the "date" class if the model has >1 class. Default: max over all classes. */
  dateClassIndex?: number;
  /** Frames a box must persist before it is shown. Default 3 */
  minStableFrames?: number;
  /** ms with no detection before boxes are cleared. Default 400 */
  lingerMs?: number;
  /** Plausible box area as a fraction of the displayed video area */
  minAreaFrac?: number; // default 0.0005
  maxAreaFrac?: number; // default 0.2
  /** Plausible box aspect ratio (width / height) */
  minAspect?: number; // default 1.3
  maxAspect?: number; // default 12
  /** Consecutive failed frames before stopping inference. Default 3. */
  maxConsecutiveErrors?: number;
  /** Throttled console diagnostics; always disabled in production. */
  diagnostics?: boolean;
  /** Called with [] or exactly one box */
  onBoxes?: (boxes: DetectionBox[]) => void;
}

interface UseDateDetectorReturn {
  modelReady: boolean;
  usingFallback: boolean;
  detectionMs: number | null;
  errorReason: "initialization" | "inference" | null;
}

const MODEL_URL = "/models/date-detector.onnx";
const DEFAULT_SIZE = 640;

// ─────────────────────────────────────────────────────────────────────────────
// Model input size
// ─────────────────────────────────────────────────────────────────────────────
function getInputSize(session: InferenceSession): { w: number; h: number } {
  try {
    const meta = (session as unknown as { inputMetadata?: unknown }).inputMetadata;
    const first: { shape?: readonly unknown[] } | undefined = Array.isArray(meta)
      ? meta[0]
      : meta && typeof meta === "object"
        ? (Object.values(meta as object)[0] as { shape?: readonly unknown[] })
        : undefined;
    const shape = first?.shape;
    if (shape && shape.length === 4) {
      const h = shape[2];
      const w = shape[3];
      if (typeof h === "number" && typeof w === "number" && h > 0 && w > 0) {
        return { w, h };
      }
    }
  } catch {
    /* ignore */
  }
  return { w: DEFAULT_SIZE, h: DEFAULT_SIZE };
}

// ─────────────────────────────────────────────────────────────────────────────
// Letterbox (buffers owned per hook instance, reused every frame)
// ─────────────────────────────────────────────────────────────────────────────
interface LetterboxBuffers {
  ctx: CanvasRenderingContext2D;
  tensorData: Float32Array;
  w: number;
  h: number;
}

function createBuffers(w: number, h: number): LetterboxBuffers {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  return { ctx, tensorData: new Float32Array(3 * w * h), w, h };
}

interface LetterboxMeta {
  padX: number;
  padY: number;
  scale: number;
}

/** Draws the video letterboxed and fills buffers.tensorData in place (NCHW, 0-1). */
function letterboxFrame(video: HTMLVideoElement, buf: LetterboxBuffers): LetterboxMeta {
  const { ctx, w, h, tensorData } = buf;
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const scale = Math.min(w / vw, h / vh);
  const sw = Math.round(vw * scale);
  const sh = Math.round(vh * scale);
  const padX = (w - sw) / 2;
  const padY = (h - sh) / 2;

  ctx.fillStyle = "rgb(114,114,114)";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(video, padX, padY, sw, sh);

  const { data } = ctx.getImageData(0, 0, w, h);
  const plane = w * h;
  for (let i = 0, p = 0; i < plane; i++, p += 4) {
    tensorData[i] = data[p] / 255;
    tensorData[plane + i] = data[p + 1] / 255;
    tensorData[2 * plane + i] = data[p + 2] / 255;
  }
  return { padX, padY, scale };
}

// ─────────────────────────────────────────────────────────────────────────────
// Model space → displayed pixels (object-fit aware)
// ─────────────────────────────────────────────────────────────────────────────
function modelBoxToDisplay(
  mx1: number, my1: number, mx2: number, my2: number,
  lb: LetterboxMeta,
  video: HTMLVideoElement,
  fit: ObjectFit
) {
  // Undo letterbox → native video pixels
  const vx1 = (mx1 - lb.padX) / lb.scale;
  const vy1 = (my1 - lb.padY) / lb.scale;
  const vx2 = (mx2 - lb.padX) / lb.scale;
  const vy2 = (my2 - lb.padY) / lb.scale;

  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const dw = video.clientWidth;
  const dh = video.clientHeight;

  let sx: number, sy: number;
  if (fit === "fill") {
    sx = dw / vw;
    sy = dh / vh;
  } else {
    const s = fit === "cover" ? Math.max(dw / vw, dh / vh) : Math.min(dw / vw, dh / vh);
    sx = sy = s;
  }
  const offX = (dw - vw * sx) / 2;
  const offY = (dh - vh * sy) / 2;

  const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v));
  return {
    x1: clamp(vx1 * sx + offX, dw),
    y1: clamp(vy1 * sy + offY, dh),
    x2: clamp(vx2 * sx + offX, dw),
    y2: clamp(vy2 * sy + offY, dh),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// YOLOv8-style decode (no objectness: attrs = 4 box values + class scores)
//   [1, N, 4+C]  or transposed [1, 4+C, N]
// ─────────────────────────────────────────────────────────────────────────────
function decodeYoloOutput(
  out: Float32Array,
  dims: readonly number[],
  confThreshold: number,
  dateClassIndex: number | undefined,
  lb: LetterboxMeta,
  video: HTMLVideoElement,
  fit: ObjectFit
): DetectionBox[] {
  if (dims.length !== 3 || dims[0] !== 1 ||
      dims.some((d) => !Number.isInteger(d) || d <= 0) ||
      !(out instanceof Float32Array) || out.length !== dims[1] * dims[2]) {
    throw new Error("Unsupported YOLO output shape or data");
  }
  const transposed = dims[1] < dims[2];
  const numAttrs = transposed ? dims[1] : dims[2];
  const n = transposed ? dims[2] : dims[1];
  const numClasses = numAttrs - 4;
  if (numClasses < 1 || (dateClassIndex !== undefined &&
      (!Number.isInteger(dateClassIndex) || dateClassIndex < 0 || dateClassIndex >= numClasses))) {
    throw new Error("Invalid YOLO class configuration");
  }

  const at = transposed
    ? (i: number, k: number) => out[k * n + i]
    : (i: number, k: number) => out[i * numAttrs + k];

  const boxes: DetectionBox[] = [];
  for (let i = 0; i < n; i++) {
    let score: number;
    if (dateClassIndex !== undefined && dateClassIndex < numClasses) {
      score = at(i, 4 + dateClassIndex);
    } else {
      score = at(i, 4);
      for (let c = 1; c < numClasses; c++) score = Math.max(score, at(i, 4 + c));
    }
    if (!Number.isFinite(score)) throw new Error("Non-finite YOLO confidence");
    if (score < confThreshold) continue;

    const cx = at(i, 0);
    const cy = at(i, 1);
    const w = at(i, 2);
    const h = at(i, 3);
    if (![cx, cy, w, h].every(Number.isFinite)) throw new Error("Non-finite YOLO coordinates");
    const d = modelBoxToDisplay(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, lb, video, fit);
    boxes.push({ ...d, confidence: score, label: "date" });
  }
  return boxes;
}

/** Returns the first rejected fruit size/shape constraint, if any. */
function rejectionReason(
  b: DetectionBox,
  dispW: number,
  dispH: number,
  o: { minAreaFrac: number; maxAreaFrac: number; minAspect: number; maxAspect: number }
): "size" | "area" | "aspect" | null {
  const w = b.x2 - b.x1;
  const h = b.y2 - b.y1;
  if (w <= 1 || h <= 1 || dispW <= 0 || dispH <= 0) return "size";
  const areaFrac = (w * h) / (dispW * dispH);
  const aspect = w / h;
  if (areaFrac < o.minAreaFrac || areaFrac > o.maxAreaFrac) return "area";
  if (aspect < o.minAspect || aspect > o.maxAspect) return "aspect";
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────────────────────────────────────
export function useDateDetector({
  videoRef,
  active,
  confidenceThreshold = 0.65,
  objectFit = "cover",
  dateClassIndex,
  minStableFrames = 3,
  lingerMs = 400,
  minAreaFrac = 0.0005,
  maxAreaFrac = 0.2,
  minAspect = 1.3,
  maxAspect = 12,
  maxConsecutiveErrors = 3,
  diagnostics = false,
  onBoxes,
}: UseDateDetectorOptions): UseDateDetectorReturn {
  const [modelReady, setModelReady] = useState(false);
  const [usingFallback, setUsingFallback] = useState(false);
  const [detectionMs, setDetectionMs] = useState<number | null>(null);
  const [errorReason, setErrorReason] = useState<UseDateDetectorReturn["errorReason"]>(null);

  // Latest options live in a ref so the loop never restarts when they change
  const optsRef = useRef({
    confidenceThreshold, objectFit, dateClassIndex, minStableFrames, lingerMs,
    minAreaFrac, maxAreaFrac, minAspect, maxAspect, maxConsecutiveErrors, diagnostics, onBoxes,
  });
  useEffect(() => {
    optsRef.current = {
      confidenceThreshold, objectFit, dateClassIndex, minStableFrames, lingerMs,
      minAreaFrac, maxAreaFrac, minAspect, maxAspect, maxConsecutiveErrors, diagnostics, onBoxes,
    };
  });

  // One effect owns the whole lifecycle: load → loop → cleanup
  useEffect(() => {
    let cancelled = false;
    let session: InferenceSession | null = null;
    let inFlight = false;
    let consecutiveErrors = 0;
    let lastDiagnosticsAt = -Infinity;
    const releaseSession = async () => {
      const owned = session;
      session = null;
      await owned?.release().catch(() => {});
    };
    const activateFallback = (reason: "initialization" | "inference") => {
      optsRef.current.onBoxes?.([]);
      setUsingFallback(true);
      setModelReady(false);
      setDetectionMs(null);
      setErrorReason(reason);
    };

    // Local loop state (no React renders per frame)
    let stableHits = 0;
    let shown = false;
    let lastShownAt = 0;
    let lastMsUpdate = 0;

    const publish = (box: DetectionBox | null) => {
      const o = optsRef.current;
      const now = performance.now();
      if (box) {
        stableHits = Math.min(stableHits + 1, o.minStableFrames + 5);
        if (stableHits >= o.minStableFrames) {
          shown = true;
          lastShownAt = now;
          o.onBoxes?.([box]); // always exactly one box
        }
      } else {
        stableHits = 0;
        if (shown && now - lastShownAt > o.lingerMs) {
          shown = false;
          stableHits = 0;
          o.onBoxes?.([]); // parent should reset its classification here
        }
      }
    };

    const start = async () => {
      // Defer initialization to avoid synchronous state updates in the effect.
      await Promise.resolve();
      if (cancelled) return;
      setModelReady(false);
      setUsingFallback(false);
      setDetectionMs(null);
      setErrorReason(null);
      optsRef.current.onBoxes?.([]);
      if (!active) return;

      let setup: {
        sess: InferenceSession;
        buffers: LetterboxBuffers;
        inputTensor: Tensor;
        inputName: string;
        outputName: string;
      } | null = null;

      try {
        const probe = await fetch(MODEL_URL, { method: "HEAD" });
        if (!probe.ok) throw new Error(`Model not found (${probe.status})`);

        const ort = await import("onnxruntime-web"); // loaded once, reused
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.wasmPaths = "/ort/";

        const sess = await ort.InferenceSession.create(MODEL_URL, {
          executionProviders: ["wasm"],
        });
        if (cancelled) {
          await sess.release().catch(() => {});
          return;
        }
        session = sess;

        const { w, h } = getInputSize(sess);
        const buffers = createBuffers(w, h);
        // Tensor wraps the same Float32Array every frame — no per-frame allocation
        const inputTensor = new ort.Tensor("float32", buffers.tensorData, [1, 3, h, w]);

        setup = {
          sess,
          buffers,
          inputTensor,
          inputName: sess.inputNames[0],
          outputName: sess.outputNames[0],
        };
        setModelReady(true);
        setUsingFallback(false);
      } catch (err) {
        if (cancelled) return;
        console.warn("[useDateDetector] Falling back to mock box:", err);
        activateFallback("initialization");
        await releaseSession();
        return;
      }

      if (!setup) return;
      const { sess, buffers, inputTensor, inputName, outputName } = setup;

      // Sequential loop: next frame is scheduled only after inference finishes
      while (!cancelled) {
        await new Promise<void>((r) => requestAnimationFrame(() => r()));
        if (cancelled) break;

        const video = videoRef.current;
        if (!video || !video.videoWidth || video.readyState < 2) {
          publish(null);
          continue;
        }

        const t0 = performance.now();
        try {
          const lb = letterboxFrame(video, buffers);
          inFlight = true;
          const results = await sess.run({ [inputName]: inputTensor });
          inFlight = false;
          if (cancelled) break;

          const out = results[outputName];
          if (!out) throw new Error("Missing YOLO output tensor");
          const o = optsRef.current;
          const raw = decodeYoloOutput(
            out.data as Float32Array,
            out.dims,
            o.confidenceThreshold,
            o.dateClassIndex,
            lb,
            video,
            o.objectFit
          );

          // Keep only plausible shapes, then the single most confident box
          let top: DetectionBox | null = null;
          const rejected = { size: 0, area: 0, aspect: 0 };
          for (const b of raw) {
            const reason = rejectionReason(b, video.clientWidth, video.clientHeight, o);
            if (reason) { rejected[reason]++; continue; }
            if (!top || b.confidence > top.confidence) top = b;
          }

          consecutiveErrors = 0;
          publish(top);
          if (process.env.NODE_ENV === "development" && o.diagnostics &&
              performance.now() - lastDiagnosticsAt >= 1000) {
            lastDiagnosticsAt = performance.now();
            console.debug("[useDateDetector] Filters", {
              confidenceCandidates: raw.length, rejected, selectedBox: top,
            });
          }

          const now = performance.now();
          if (now - lastMsUpdate > 500) {
            lastMsUpdate = now;
            setDetectionMs(Math.round(now - t0));
          }
        } catch (err) {
          inFlight = false;
          if (cancelled) break;
          console.error("[useDateDetector] Inference error:", err);
          consecutiveErrors++;
          if (consecutiveErrors >= Math.max(1, optsRef.current.maxConsecutiveErrors)) {
            activateFallback("inference");
            break;
          }
          publish(null);
        }
      }
      await releaseSession();
    };

    void start();

    return () => {
      cancelled = true;
      optsRef.current.onBoxes?.([]);
      // The running loop releases after sess.run settles; never release mid-inference.
      if (!inFlight) void releaseSession();
    };
  }, [active, videoRef]);

  return {
    modelReady: active && modelReady,
    usingFallback: active && usingFallback,
    detectionMs: active ? detectionMs : null,
    errorReason: active ? errorReason : null,
  };
}
