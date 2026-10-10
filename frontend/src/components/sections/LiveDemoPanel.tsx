"use client";

/**
 * LiveDemoPanel — Phase 5b
 *
 * Extends Phase 5a (canvas + YOLO overlay) with:
 *  - 500ms crop-classification loop hitting /api/classify
 *  - Crops the highest-confidence bounding box (10% padding, clamped to frame)
 *    or falls back to the full frame if no box is present / model is in fallback
 *  - Stability buffer: 2 consecutive same-class responses before pushing to context
 *  - On failure: keeps last good result; shows "retrying" note to AIClassifierDemo
 *  - Abort controller on unmount / Live Demo exit
 *  - Pauses automatically when the browser tab is hidden
 */

import React, { useRef, useCallback, useEffect } from "react";
import { X, Camera as CameraIcon, Zap, AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLiveDemo } from "../layout/LiveDemoLayout";
import type { LiveClassifyResult } from "../layout/LiveDemoLayout";
import CameraFeed from "./CameraFeed";
import { useDateDetector, type DetectionBox } from "@/hooks/useDateDetector";

// ──────────────────────────────────────────────────────────────────────────────
// Editable fruit-detector settings. Diagnostics never run in production.
export const DATE_DETECTOR_SETTINGS = {
  confidenceThreshold: 0.40,
  minAreaFrac: 0.001,
  maxAreaFrac: 0.80,
  minAspect: 0.25,
  maxAspect: 4,
  minStableFrames: 2,
  lingerMs: 600,
  maxConsecutiveErrors: 3,
  diagnostics: process.env.NODE_ENV === "development",
};

// Classification interval
// ──────────────────────────────────────────────────────────────────────────────
const CLASSIFY_INTERVAL_MS = 500;

interface CapturedFrame {
  blob: Blob;
  width: number;
  height: number;
}

// ──────────────────────────────────────────────────────────────────────────────
// Canvas drawing — pure, no React state
// ──────────────────────────────────────────────────────────────────────────────

function drawChip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bgColor: string
) {
  const FONT = "bold 12px system-ui, sans-serif";
  ctx.font = FONT;
  const metrics = ctx.measureText(text);
  const padX = 6;
  const chipW = metrics.width + padX * 2;
  const chipH = 20;
  const chipY = Math.max(0, y - chipH - 2);
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(x, chipY, chipW, chipH, 4);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.fillText(text, x + padX, chipY + chipH - 5);
}

function drawBoxes(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  videoRef: React.RefObject<HTMLVideoElement | null>,
  boxes: DetectionBox[],
  isFallback: boolean,
  labelOverrides: Map<number, string> | undefined,
  defaultLabel: string
) {
  const canvas = canvasRef.current;
  const video = videoRef.current;
  if (!canvas || !video) return;
  const w = video.clientWidth;
  const h = video.clientHeight;
  if (w === 0 || h === 0) return;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);

  if (isFallback || boxes.length === 0) {
    if (!isFallback) return;
    const bw = w * 0.55, bh = h * 0.55;
    const bx = (w - bw) / 2, by = (h - bh) / 2;
    ctx.strokeStyle = "#22c55e";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 4]);
    ctx.strokeRect(bx, by, bw, bh);
    const label = labelOverrides?.get(0);
    drawChip(ctx, bx, by, label ?? defaultLabel, "#22c55e");
    return;
  }

  ctx.setLineDash([]);
  boxes.forEach((box, i) => {
    const label = labelOverrides?.get(i) ?? defaultLabel;
    ctx.strokeStyle = "#22c55e";
    ctx.lineWidth = 2;
    ctx.strokeRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);
    drawChip(ctx, box.x1, box.y1, label, "#22c55e");
  });
}

// ──────────────────────────────────────────────────────────────────────────────
// Frame / crop capture helpers
// ──────────────────────────────────────────────────────────────────────────────

async function captureFullFrame(video: HTMLVideoElement): Promise<CapturedFrame | null> {
  if (!video.videoWidth) return null;
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0);
  return new Promise<CapturedFrame | null>((resolve) =>
    canvas.toBlob((blob) =>
      resolve(blob ? { blob, width: canvas.width, height: canvas.height } : null),
      "image/jpeg",
      0.85
    )
  );
}

/**
 * Crop the bounding box region from the VIDEO's natural resolution.
 * `box` coords are in DISPLAYED element space; we reverse-map to natural res.
 */
async function cropBox(
  video: HTMLVideoElement,
  box: DetectionBox,
  padding = 0.1
): Promise<CapturedFrame | null> {
  if (!video.videoWidth) return null;
  const scaleX = video.videoWidth / video.clientWidth;
  const scaleY = video.videoHeight / video.clientHeight;

  const bw = (box.x2 - box.x1) * scaleX;
  const bh = (box.y2 - box.y1) * scaleY;
  const padPx = Math.min(bw, bh) * padding;

  const sx = Math.max(0, box.x1 * scaleX - padPx);
  const sy = Math.max(0, box.y1 * scaleY - padPx);
  const sw = Math.min(video.videoWidth - sx, bw + padPx * 2);
  const sh = Math.min(video.videoHeight - sy, bh + padPx * 2);

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(sw);
  canvas.height = Math.round(sh);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return new Promise<CapturedFrame | null>((resolve) =>
    canvas.toBlob((blob) =>
      resolve(blob ? { blob, width: canvas.width, height: canvas.height } : null),
      "image/jpeg",
      0.85
    )
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Component
// ──────────────────────────────────────────────────────────────────────────────

export default function LiveDemoPanel() {
  const t = useTranslations("liveDemo");
  const {
    setIsLiveDemo,
    setCapturedImage,
    isLiveDemo,
    setLiveResult,
    setIsLiveRetrying,
  } = useLiveDemo();

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Label overrides for canvas chips (populated by classify loop)
  const labelOverridesRef = useRef<Map<number, string>>(new Map());
  // Latest boxes from detector loop
  const latestBoxesRef = useRef<DetectionBox[]>([]);
  // Classify-loop state (all refs → no re-renders per tick)
  const busyRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const prevClassRef = useRef<string | null>(null);
  const consecutiveRef = useRef(0);
  const usingFallbackRef = useRef(false);

  // ── Detection loop callback ───────────────────────────────────────────────
  const onBoxes = useCallback((boxes: DetectionBox[]) => {
    latestBoxesRef.current = boxes;
    drawBoxes(canvasRef, videoRef, boxes, usingFallbackRef.current, labelOverridesRef.current, t("dateLabel"));
  }, [t]);

  const { usingFallback, modelReady, detectionMs, errorReason } = useDateDetector({
    ...DATE_DETECTOR_SETTINGS,
    videoRef,
    active: isLiveDemo,
    onBoxes,
  });

  // Keep usingFallback in a ref so the classify loop (setInterval closure) always reads the latest value
  useEffect(() => {
    usingFallbackRef.current = usingFallback;
  }, [usingFallback]);

  // ── Fallback mock box ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!usingFallback || !isLiveDemo) return;
    const id = setInterval(() => {
      drawBoxes(canvasRef, videoRef, [], true, labelOverridesRef.current, t("dateLabel"));
    }, 66);
    return () => clearInterval(id);
  }, [usingFallback, isLiveDemo, t]);

  // ── Canvas resize sync ────────────────────────────────────────────────────
  useEffect(() => {
    if (!isLiveDemo) return;
    const onResize = () => {
      const boxes = latestBoxesRef.current;
      drawBoxes(canvasRef, videoRef, boxes, usingFallbackRef.current, labelOverridesRef.current, t("dateLabel"));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [isLiveDemo, t]);

  // ── 500ms crop-classification loop ───────────────────────────────────────
  useEffect(() => {
    if (!isLiveDemo) return;

    const intervalId = setInterval(async () => {
      // Skip if tab is hidden or a request is already in flight
      if (document.hidden || busyRef.current) return;

      const video = videoRef.current;
      if (!video?.videoWidth) return; // camera not streaming yet

      const boxes = latestBoxesRef.current;
      const isFallback = usingFallbackRef.current;
      const isBboxCrop = !isFallback && boxes.length > 0;

      // ── Encode: produce JPEG blob ─────────────────────────────────────────
      let capturedFrame: CapturedFrame | null;
      if (!isBboxCrop) {
        capturedFrame = await captureFullFrame(video);
      } else {
        capturedFrame = await cropBox(video, boxes[0], 0.1);
        if (!capturedFrame) {
          capturedFrame = await captureFullFrame(video);
        }
      }

      if (!capturedFrame) return;
      const { blob } = capturedFrame;

      busyRef.current = true;
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const fd = new FormData();
        fd.append("image", blob, "frame.jpg");

        const res = await fetch("/api/classify", {
          method: "POST",
          body: fd,
          signal: controller.signal,
        });


        if (!res.ok) throw new Error(`${res.status}`);
        const data: LiveClassifyResult = await res.json();

        // Skip if gate rejected the frame (not a date)
        if (data.is_date === false) {
          // Don't thrash — just skip this tick
          prevClassRef.current = null;
          consecutiveRef.current = 0;
          return;
        }

        // Stability: commit to React state only after 2 same-class responses
        if (data.variety && data.variety === prevClassRef.current) {
          consecutiveRef.current++;
          if (consecutiveRef.current >= 2) {
            setLiveResult(data);
            setIsLiveRetrying(false);
            // Update label chip for the primary box
            // Confidence is retained in API data but hidden in the canvas chip.
            // const label = `${data.variety} · ${Math.round(data.confidence)}%`;
            const label = data.variety;
            labelOverridesRef.current.set(0, label);
          }
        } else {
          prevClassRef.current = data.variety ?? null;
          consecutiveRef.current = 1;
        }
      } catch (err: unknown) {
        const isAbort = (err as Error)?.name === "AbortError";
        if (!isAbort) {
          setIsLiveRetrying(true);
        }
      } finally {
        busyRef.current = false;
        abortRef.current = null;
      }
    }, CLASSIFY_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
      abortRef.current?.abort();
      busyRef.current = false;
    };
  }, [isLiveDemo, setLiveResult, setIsLiveRetrying]);

  // ──────────────────────────────────────────────────────────────────────────
  return (
    <div className="relative w-full h-full bg-black overflow-hidden">

      {/* ── Camera feed ──────────────────────────────────────────────────── */}
      <CameraFeed
        ref={videoRef}
        fullScreen
        onCapture={(blob, url) => setCapturedImage({ blob, url })}
      />

      {/* ── Bounding-box canvas ──────────────────────────────────────────── */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ zIndex: 5 }}
      />

      {/* ── Fallback note ─────────────────────────────────────────────────── */}
      {usingFallback && (
        <div
          className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5
                     px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-sm border border-amber-400/30
                     text-amber-300 text-[11px] font-medium whitespace-nowrap"
        >
          <AlertTriangle className="w-3 h-3 shrink-0" />
          <span>{t(errorReason === "inference" ? "inferenceFallback" : "initializationFallback")}</span>
        </div>
      )}

      {/* ── Model ready / FPS indicator ──────────────────────────────────── */}
      {modelReady && detectionMs !== null && (
        <div
          className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5
                     px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-sm border border-green-400/30
                     text-green-300 text-[11px] font-medium whitespace-nowrap"
        >
          <Zap className="w-3 h-3 shrink-0" />
          <span>{t("yoloFPS", { ms: detectionMs })}</span>
        </div>
      )}

      {/* ── Right-edge floating icon controls ────────────────────────────── */}
      <div className="absolute top-1/2 right-3 -translate-y-1/2 flex flex-col gap-3 z-30">
        <div
          title={t("liveCamera")}
          className="flex items-center justify-center w-10 h-10 rounded-xl bg-black/50 backdrop-blur-md border border-white/10 text-white/80 cursor-default"
        >
          <CameraIcon className="w-5 h-5" />
        </div>
        <div className="w-1.5 h-1.5 rounded-full bg-white/20 mx-auto" />
        <button
          onClick={() => setIsLiveDemo(false)}
          title={t("exit")}
          className="flex items-center justify-center w-10 h-10 rounded-xl bg-black/50 backdrop-blur-md border border-white/10 text-white/60 hover:text-red-400 hover:border-red-400/40 hover:bg-red-950/50 transition-all cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* ── Bottom hint ──────────────────────────────────────────────────── */}
      <div className="absolute bottom-5 left-0 right-0 flex justify-center pointer-events-none z-10">
        <span className="text-[11px] text-white/40 tracking-widest uppercase font-medium select-none">
          {usingFallback ? t("placeDate") : t("detecting")}
        </span>
      </div>
    </div>
  );
}
