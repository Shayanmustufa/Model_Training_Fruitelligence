/**
 * ScanFrame — CSS/SVG corner-bracket + scan-line + ring overlay.
 *
 * Built entirely in code (not an image) so it can react to classifier state
 * in Phase B. This component is STATIC in Phase A — no animation yet.
 *
 * Semantic hooks (Phase B animation targets):
 *   data-scan  — the scan-line element (GSAP will animate top: 0% → 100%)
 *   data-ring  — the soft glow ring (GSAP will pulse opacity)
 *
 * Props:
 *   status  — StageStatus from useStageStatus (changes corner color in Phase B)
 *   children — the image preview / dropzone content
 */

"use client";

import React from "react";
import type { StageStatus } from "@/hooks/useStageStatus";

interface ScanFrameProps {
  status: StageStatus;
  children: React.ReactNode;
  /** Extra class on the frame wrapper */
  className?: string;
}

export default function ScanFrame({
  status,
  children,
  className = "",
}: ScanFrameProps) {
  // Corner accent colour driven by status token (no hard-coded colors).
  // In Phase A all are the same; Phase B will animate these.
  const cornerColor =
    status === "scanning"
      ? "var(--orchard-accent)"
      : status === "result"
      ? "var(--orchard-success)"
      : status === "error"
      ? "var(--orchard-destructive)"
      : "var(--orchard-primary)";

  const cornerLen = 22;
  const cornerW = 3;

  return (
    <div
      className={`relative ${className}`}
      data-stage-frame
      aria-hidden="false"
    >
      {/* ── Soft glow ring (Phase B: GSAP pulse) ─────────────────────────── */}
      <div
        data-ring
        className="
          pointer-events-none absolute inset-0 rounded-2xl
          ring-2 ring-primary/20
          shadow-[0_0_32px_0_rgba(47,125,79,0.12)]
          transition-shadow duration-500
        "
      />

      {/* ── Corner brackets (SVG) ─────────────────────────────────────────── */}
      {/* Top-left */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 z-20"
        width={cornerLen + cornerW}
        height={cornerLen + cornerW}
        viewBox={`0 0 ${cornerLen + cornerW} ${cornerLen + cornerW}`}
      >
        <path
          d={`M${cornerLen},${cornerW} L${cornerW},${cornerW} L${cornerW},${cornerLen}`}
          stroke={cornerColor}
          strokeWidth={cornerW}
          fill="none"
          strokeLinecap="round"
        />
      </svg>

      {/* Top-right */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 z-20"
        width={cornerLen + cornerW}
        height={cornerLen + cornerW}
        viewBox={`0 0 ${cornerLen + cornerW} ${cornerLen + cornerW}`}
      >
        <path
          d={`M${cornerW},${cornerW} L${cornerLen},${cornerW} L${cornerLen},${cornerLen}`}
          stroke={cornerColor}
          strokeWidth={cornerW}
          fill="none"
          strokeLinecap="round"
        />
      </svg>

      {/* Bottom-left */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 z-20"
        width={cornerLen + cornerW}
        height={cornerLen + cornerW}
        viewBox={`0 0 ${cornerLen + cornerW} ${cornerLen + cornerW}`}
      >
        <path
          d={`M${cornerLen},${cornerLen} L${cornerW},${cornerLen} L${cornerW},${cornerW}`}
          stroke={cornerColor}
          strokeWidth={cornerW}
          fill="none"
          strokeLinecap="round"
        />
      </svg>

      {/* Bottom-right */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 z-20"
        width={cornerLen + cornerW}
        height={cornerLen + cornerW}
        viewBox={`0 0 ${cornerLen + cornerW} ${cornerLen + cornerW}`}
      >
        <path
          d={`M${cornerW},${cornerLen} L${cornerLen},${cornerLen} L${cornerLen},${cornerW}`}
          stroke={cornerColor}
          strokeWidth={cornerW}
          fill="none"
          strokeLinecap="round"
        />
      </svg>

      {/* ── Scan line (Phase B: GSAP animate top 0% → 100%) ──────────────── */}
      {status === "scanning" && (
        <div
          data-scan
          aria-hidden="true"
          className="
            pointer-events-none absolute left-2 right-2 h-[2px] top-0 z-30
            bg-gradient-to-r from-transparent via-accent to-transparent
            animate-scan-laser shadow-glow-accent
          "
        />
      )}

      {/* Content */}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
