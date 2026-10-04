"use client";

/**
 * LiveDemoPanel — Phase 5a
 *
 * Full-bleed camera feed with a transparent canvas overlay.
 * The canvas draws bounding boxes from the useDateDetector hook.
 *
 * Fallback (no ONNX model): draws a centred dashed green mock box.
 * Real ONNX path: activates automatically when public/models/date-detector.onnx exists.
 *
 * Phase 5b will add the 500ms crop-classification loop on top of this.
 */

import React, { useRef, useCallback, useEffect } from "react";
import { X, Camera as CameraIcon, Zap, AlertTriangle } from "lucide-react";
import { useLiveDemo } from "../layout/LiveDemoLayout";
import CameraFeed from "./CameraFeed";
import { useDateDetector, type DetectionBox } from "@/hooks/useDateDetector";

// ──────────────────────────────────────────────────────────────────────────────
// Canvas drawing — pure function, called from onBoxes (no React state updates)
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
  const padY = 4;
  const chipW = metrics.width + padX * 2;
  const chipH = 20;
  const chipY = Math.max(0, y - chipH - 2);

  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(x, chipY, chipW, chipH, 4);
  ctx.fill();

  ctx.fillStyle = "#fff";
  ctx.fillText(text, x + padX, chipY + chipH - padY - 1);
}

function drawBoxes(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  videoRef: React.RefObject<HTMLVideoElement | null>,
  boxes: DetectionBox[],
  isFallback: boolean,
  labelOverrides?: Map<number, string>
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
    if (!isFallback) return; // no boxes, not fallback — nothing to draw
    // Centred mock dashed box
    const bw = w * 0.55;
    const bh = h * 0.55;
    const bx = (w - bw) / 2;
    const by = (h - bh) / 2;
    ctx.strokeStyle = "#22c55e";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 4]);
    ctx.strokeRect(bx, by, bw, bh);
    drawChip(ctx, bx, by, "date", "#22c55e");
    return;
  }

  // Real boxes
  ctx.setLineDash([]);
  boxes.forEach((box, i) => {
    const label = labelOverrides?.get(i) ?? "date";
    ctx.strokeStyle = "#22c55e";
    ctx.lineWidth = 2;
    ctx.strokeRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);
    drawChip(ctx, box.x1, box.y1, label, "#22c55e");
  });
}

// ──────────────────────────────────────────────────────────────────────────────
// Component
// ──────────────────────────────────────────────────────────────────────────────

export default function LiveDemoPanel() {
  const { setIsLiveDemo, setCapturedImage, isLiveDemo } = useLiveDemo();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Label overrides injected by Phase 5b (class · confidence%)
  // Pre-create the ref here so Phase 5b can write to it without a new hook
  const labelOverridesRef = useRef<Map<number, string>>(new Map());

  const onBoxes = useCallback(
    (boxes: DetectionBox[]) => {
      drawBoxes(canvasRef, videoRef, boxes, false, labelOverridesRef.current);
    },
    []
  );

  const { usingFallback, modelReady, detectionMs } = useDateDetector({
    videoRef,
    active: isLiveDemo,
    onBoxes,
  });

  // When fallback, draw mock box at ~15fps via its own interval
  useEffect(() => {
    if (!usingFallback || !isLiveDemo) return;
    const id = setInterval(() => {
      drawBoxes(canvasRef, videoRef, [], true, undefined);
    }, 66); // ~15fps
    return () => clearInterval(id);
  }, [usingFallback, isLiveDemo]);

  // Re-sync canvas size on window resize
  useEffect(() => {
    if (!isLiveDemo) return;
    const onResize = () => {
      drawBoxes(canvasRef, videoRef, [], usingFallback, labelOverridesRef.current);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [isLiveDemo, usingFallback]);

  return (
    // Full-bleed container — no padding, no header bar
    <div className="relative w-full h-full bg-black overflow-hidden">

      {/* ── Camera feed fills the whole panel ────────────────────────────── */}
      <CameraFeed
        ref={videoRef}
        fullScreen
        onCapture={(blob, url) => setCapturedImage({ blob, url })}
      />

      {/* ── Bounding-box canvas — exactly over the video ─────────────────── */}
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
          <span>Detector offline — mock overlay</span>
        </div>
      )}

      {/* ── Model ready indicator (debug) ────────────────────────────────── */}
      {modelReady && detectionMs !== null && (
        <div
          className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5
                     px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-sm border border-green-400/30
                     text-green-300 text-[11px] font-medium whitespace-nowrap"
        >
          <Zap className="w-3 h-3 shrink-0" />
          <span>YOLO · {detectionMs} ms</span>
        </div>
      )}

      {/* ── Right-edge floating overlay ───────────────────────────────────
          A narrow column of icon buttons pinned to the right side.
          No nav bar — just icons with tooltips.                            */}
      <div className="absolute top-1/2 right-3 -translate-y-1/2 flex flex-col gap-3 z-30">
        {/* Camera label badge */}
        <div
          title="Live Camera"
          className="flex items-center justify-center w-10 h-10 rounded-xl bg-black/50 backdrop-blur-md border border-white/10 text-white/80 cursor-default"
        >
          <CameraIcon className="w-5 h-5" />
        </div>

        {/* Divider dot */}
        <div className="w-1.5 h-1.5 rounded-full bg-white/20 mx-auto" />

        {/* Exit Live Demo */}
        <button
          onClick={() => setIsLiveDemo(false)}
          title="Exit Live Demo"
          className="flex items-center justify-center w-10 h-10 rounded-xl bg-black/50 backdrop-blur-md border border-white/10 text-white/60 hover:text-red-400 hover:border-red-400/40 hover:bg-red-950/50 transition-all cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* ── Bottom hint ──────────────────────────────────────────────────── */}
      <div className="absolute bottom-5 left-0 right-0 flex justify-center pointer-events-none z-10">
        <span className="text-[11px] text-white/40 tracking-widest uppercase font-medium select-none">
          {usingFallback ? "Place date in frame" : "Detecting dates…"}
        </span>
      </div>
    </div>
  );
}
