"use client";

/** Browser detector overlay with sequential, target-scoped live classification. */

import React, { useRef, useCallback, useEffect } from "react";
import { X, Camera as CameraIcon, Zap, AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLiveDemo } from "../layout/LiveDemoLayout";
import CameraFeed from "./CameraFeed";
import { useDateDetector, type DetectionBox } from "@/hooks/useDateDetector";
import { LiveClassificationController, captureLiveFrame, LIVE_CLASSIFICATION_SETTINGS } from "@/lib/liveClassification";
export { LIVE_CLASSIFICATION_SETTINGS } from "@/lib/liveClassification";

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
export default function LiveDemoPanel() {
  const t = useTranslations("liveDemo");
  const exitButtonRef = useRef<HTMLButtonElement>(null);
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
  const classifierRef = useRef<LiveClassificationController | null>(null);
  const defaultLabelRef = useRef(t("dateLabel"));
  const usingFallbackRef = useRef(false);
  useEffect(() => { defaultLabelRef.current = t("dateLabel"); }, [t]);

  const onBoxes = useCallback((boxes: DetectionBox[]) => {
    latestBoxesRef.current = boxes;
    classifierRef.current?.setTarget(boxes[0] ?? null, usingFallbackRef.current);
    drawBoxes(canvasRef, videoRef, boxes, usingFallbackRef.current, labelOverridesRef.current, t("dateLabel"));
  }, [t]);

  const { usingFallback, modelReady, detectionMs, errorReason } = useDateDetector({
    ...DATE_DETECTOR_SETTINGS,
    videoRef,
    active: isLiveDemo,
    onBoxes,
  });

  // A fallback transition starts a fresh target generation.
  useEffect(() => {
    usingFallbackRef.current = usingFallback;
    classifierRef.current?.setTarget(latestBoxesRef.current[0] ?? null, usingFallback);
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

  useEffect(() => {
    if (!classifierRef.current) {
      classifierRef.current = new LiveClassificationController({
        canCapture: () => !document.hidden && !!videoRef.current?.videoWidth,
        capture: box => videoRef.current ? captureLiveFrame(videoRef.current, box) : Promise.resolve(null),
        request: async (frame, signal) => {
          const fd = new FormData();
          fd.append("image", frame.blob, "frame.jpg");
          const response = await fetch("/api/classify", { method: "POST", body: fd, signal });
          if (!response.ok) throw new Error(`${response.status}`);
          return { data: await response.json(), serverTiming: response.headers.get("Server-Timing") };
        },
        publish: result => {
          labelOverridesRef.current.clear();
          // Confidence stays internal: `${result?.variety} · ${Math.round(result?.confidence ?? 0)}%`.
          if (result) labelOverridesRef.current.set(0, result.variety);
          setLiveResult(result);
          drawBoxes(canvasRef, videoRef, latestBoxesRef.current, usingFallbackRef.current,
            labelOverridesRef.current, defaultLabelRef.current);
        },
        retrying: setIsLiveRetrying,
        debug: (event, details) => console.debug(`[live-classify] ${event}`, details),
      }, LIVE_CLASSIFICATION_SETTINGS);
    }
    const classifier = classifierRef.current;
    if (isLiveDemo) {
      classifier.setTarget(latestBoxesRef.current[0] ?? null, usingFallbackRef.current);
      classifier.start();
    }
    return () => classifier.stop();
  }, [isLiveDemo, setLiveResult, setIsLiveRetrying]);

  useEffect(() => {
    if (isLiveDemo && window.matchMedia("(max-width: 1023px)").matches) exitButtonRef.current?.focus();
  }, [isLiveDemo]);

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
      <div className="absolute top-1/2 end-3 -translate-y-1/2 flex flex-col gap-3 z-30">
        <div
          title={t("liveCamera")}
          className="flex items-center justify-center w-11 h-11 rounded-xl bg-black/50 backdrop-blur-md border border-white/10 text-white/80 cursor-default"
        >
          <CameraIcon className="w-5 h-5" />
        </div>
        <div className="w-1.5 h-1.5 rounded-full bg-white/20 mx-auto" />
        <button
          ref={exitButtonRef}
          onClick={() => {
            setIsLiveDemo(false);
            requestAnimationFrame(() => document.querySelector<HTMLButtonElement>("[data-live-toggle]")?.focus());
          }}
          title={t("exit")}
          aria-label={t("exit")}
          className="flex items-center justify-center w-11 h-11 rounded-xl bg-black/50 backdrop-blur-md border border-white/10 text-white/90 hover:text-red-400 hover:border-red-400/40 hover:bg-red-950/50 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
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
