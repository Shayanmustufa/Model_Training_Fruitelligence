"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { hoverLift, pressScale } from "@/lib/motion";
import { motion, useReducedMotion } from "framer-motion";

/**
 * Button
 *
 * Semantic variants: primary, secondary, outline, ghost, destructive
 * Sizes: sm, md, lg
 * Optional `loading` state disables interaction and shows a spinner.
 */

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "destructive";

export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  iconLeft?: React.ReactNode;
  iconRight?: React.ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-on-primary hover:bg-primary-hover shadow-sm hover:shadow-md focus-visible:ring-ring/40",
  secondary:
    "bg-secondary text-foreground hover:bg-secondary/70 focus-visible:ring-ring/40",
  outline:
    "border border-primary text-primary hover:bg-primary/6 focus-visible:ring-ring/40",
  ghost:
    "text-primary hover:bg-primary/6 focus-visible:ring-ring/40",
  destructive:
    "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/40",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-12 px-6 text-base gap-2.5",
};

export const Button: React.FC<ButtonProps> = ({
  variant = "primary",
  size = "md",
  loading = false,
  iconLeft,
  iconRight,
  fullWidth = false,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}) => {
  const reduced = useReducedMotion();

  const isDisabled = disabled || loading;

  return (
    <motion.button
      type={type}
      disabled={isDisabled}
      whileHover={reduced ? undefined : hoverLift}
      whileTap={reduced ? undefined : pressScale}
      className={cn(
        "inline-flex items-center justify-center font-semibold",
        "rounded-lg transition-[background-color,box-shadow] duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-offset-background-light",
        "focus-ring-custom",
        "cursor-pointer select-none",
        "disabled:opacity-50 disabled:pointer-events-none",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && "w-full",
        className
      )}
      {...(rest as React.ComponentProps<typeof motion.button>)}
    >
      {loading && (
        <svg
          className="h-4 w-4 animate-spin"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="3"
          />
          <path
            className="opacity-90"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z"
          />
        </svg>
      )}
      {!loading && iconLeft && <span className="shrink-0">{iconLeft}</span>}
      {children}
      {!loading && iconRight && <span className="shrink-0">{iconRight}</span>}
    </motion.button>
  );
};

export default Button;
