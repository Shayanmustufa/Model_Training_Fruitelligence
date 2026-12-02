import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Input
 *
 * Text / email / search input with label + description + error.
 * Fully controlled — pass `value` + `onChange`.
 */

export type InputSize = "sm" | "md" | "lg";

export interface InputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  label?: string;
  description?: string;
  error?: string;
  icon?: React.ReactNode;
  size?: InputSize;
}

const SIZE_CLASSES: Record<InputSize, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-3.5 text-sm",
  lg: "h-12 px-4 text-base",
};

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    { label, description, error, icon, size = "md", id, className, ...rest },
    ref
  ) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const descId = description ? `${inputId}-desc` : undefined;
    const errId = error ? `${inputId}-error` : undefined;
    const ariaDescribedBy =
      [descId, errId].filter(Boolean).join(" ") || undefined;

    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="font-body text-xs font-semibold text-foreground"
          >
            {label}
          </label>
        )}
        <div className="relative">
          {icon && (
            <span className="absolute inset-y-0 start-3 flex items-center text-foreground-muted pointer-events-none">
              {icon}
            </span>
          )}
          <input
            id={inputId}
            ref={ref}
            aria-invalid={error ? "true" : undefined}
            aria-describedby={ariaDescribedBy}
            className={cn(
              "w-full rounded-lg border bg-surface font-body text-foreground",
              "placeholder:text-foreground-muted/60",
              "transition-[border-color,box-shadow] duration-150",
              "focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-ring",
              "disabled:opacity-50 disabled:cursor-not-allowed",
              icon ? "ps-9" : "ps-3.5",
              "pe-3.5",
              SIZE_CLASSES[size],
              error
                ? "border-destructive focus:border-destructive focus:ring-destructive/20"
                : "border-border hover:border-border/80",
              className
            )}
            {...rest}
          />
        </div>
        {description && (
          <p
            id={descId}
            className="font-body text-xs text-foreground-muted"
          >
            {description}
          </p>
        )}
        {error && (
          <p
            id={errId}
            role="alert"
            className="font-body text-xs text-destructive font-medium"
          >
            {error}
          </p>
        )}
      </div>
    );
  }
);
Input.displayName = "Input";

export default Input;
