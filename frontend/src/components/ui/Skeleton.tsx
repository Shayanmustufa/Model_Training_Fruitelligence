import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Skeleton
 *
 * Placeholder block that pulses while content loads.
 * Use for any loading state that mirrors the shape of the
 * final content (cards, lines, avatars, etc.).
 */

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Tailwind height class, e.g. "h-4" or "h-12". Defaults to "h-4". */
  height?: string;
  /** Tailwind width class, e.g. "w-32" or "w-full". Defaults to "w-full". */
  width?: string;
  /** Set to render as a rounded-full pill (avatars, avatars). */
  rounded?: "none" | "sm" | "md" | "lg" | "xl" | "full";
}

const ROUNDED_CLASSES: Record<NonNullable<SkeletonProps["rounded"]>, string> = {
  none: "",
  sm: "rounded-sm",
  md: "rounded-md",
  lg: "rounded-lg",
  xl: "rounded-xl",
  full: "rounded-full",
};

export const Skeleton: React.FC<SkeletonProps> = ({
  height = "h-4",
  width = "w-full",
  rounded = "md",
  className,
  ...rest
}) => (
  <div
    className={cn(
      "animate-pulse bg-border/50",
      ROUNDED_CLASSES[rounded],
      height,
      width,
      className
    )}
    aria-hidden="true"
    {...rest}
  />
);

export default Skeleton;
