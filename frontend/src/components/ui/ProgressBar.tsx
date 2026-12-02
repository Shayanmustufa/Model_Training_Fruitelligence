"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * ProgressBar
 *
 * Animated fill bar for confidence scores and probability breakdowns.
 * Respects `prefers-reduced-motion` — renders the final width instantly
 * for users who have requested reduced motion.
 *
 * Color comes from `variant` so a single component can render
 * confidence (primary), probability (accent), or status (success /
 * destructive / warning) bars.
 */

export type ProgressBarVariant =
  | "primary"
  | "accent"
  | "success"
  | "destructive"
  | "warning";

export interface ProgressBarProps {
  /** 0–100 */
  value: number;
  max?: number;
  variant?: ProgressBarVariant;
  /** Optional label rendered above the bar. */
  label?: string;
  /** Optional numeric readout rendered to the right of the bar. */
  showValue?: boolean;
  /** Height class, e.g. "h-2". Defaults to "h-2". */
  height?: "h-1.5" | "h-2" | "h-3";
  className?: string;
  /** Override the animation duration (seconds). */
  duration?: number;
}

const FILL_CLASSES: Record<ProgressBarVariant, string> = {
  primary: "bg-primary",
  accent: "bg-accent",
  success: "bg-success",
  destructive: "bg-destructive",
  warning: "bg-near-spoilage",
};

const TRACK_CLASSES = "bg-border/40";

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max = 100,
  variant = "primary",
  label,
  showValue = false,
  height = "h-2",
  className,
  duration = 0.8,
}) => {
  const t = useTranslations("progressBar");
  const reduced = useReducedMotion();
  const clamped = Math.min(Math.max(value, 0), max);
  const pct = (clamped / max) * 100;

  return (
    <div className={cn("flex flex-col gap-1.5 w-full", className)}>
      {(label || showValue) && (
        <div className="flex items-center justify-between font-body text-xs">
          {label && (
            <span className="text-foreground-muted font-medium">{label}</span>
          )}
          {showValue && (
            <span className="text-foreground font-semibold tabular-nums">
              {Math.round(clamped)}
              {max === 100 ? "%" : ` / ${max}`}
            </span>
          )}
        </div>
      )}
      <div
        className={cn(
          "relative w-full overflow-hidden rounded-full",
          height,
          TRACK_CLASSES
        )}
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={label ?? t("label")}
      >
        <motion.div
          className={cn(
            "absolute inset-y-0 start-0 rounded-full",
            FILL_CLASSES[variant]
          )}
          initial={reduced ? { width: `${pct}%` } : { width: "0%" }}
          animate={{ width: `${pct}%` }}
          transition={
            reduced
              ? { duration: 0 }
              : { duration, ease: [0.33, 1, 0.68, 1] }
          }
        />
      </div>
    </div>
  );
};

export default ProgressBar;
