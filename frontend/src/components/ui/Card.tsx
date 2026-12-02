import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Card
 *
 * Semantic surfaces: surface, muted, glass, dark.
 * Optional `hover` lift effect (translateY + shadow).
 */

export type CardVariant = "surface" | "muted" | "glass" | "dark";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  hover?: boolean;
  padded?: boolean;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  surface: "bg-surface border border-border",
  muted: "bg-background-alt border border-border/40",
  glass: "glass-card",
  dark: "bg-surface-dark border border-border-dark",
};

export const Card: React.FC<CardProps> = ({
  variant = "surface",
  hover = false,
  padded = true,
  className,
  children,
  ...rest
}) => (
  <div
    className={cn(
      "rounded-2xl overflow-hidden transition-[box-shadow,transform] duration-200",
      VARIANT_CLASSES[variant],
      padded && "p-5 sm:p-6",
      hover &&
        "hover:shadow-lg hover:-translate-y-0.5 cursor-default",
      className
    )}
    {...rest}
  >
    {children}
  </div>
);

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...rest
}) => (
  <div className={cn("flex flex-col gap-1.5 mb-4", className)} {...rest} />
);

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({
  className,
  ...rest
}) => (
  <h3
    className={cn("font-display font-semibold text-lg text-foreground", className)}
    {...rest}
  />
);

export const CardDescription: React.FC<
  React.HTMLAttributes<HTMLParagraphElement>
> = ({ className, ...rest }) => (
  <p
    className={cn("font-body text-sm text-foreground-muted", className)}
    {...rest}
  />
);

export const CardContent: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...rest
}) => (
  <div className={cn("flex flex-col gap-3", className)} {...rest} />
);

export const CardFooter: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...rest
}) => (
  <div
    className={cn("flex items-center gap-3 pt-4 mt-4 border-t border-border/40", className)}
    {...rest}
  />
);

export default Card;
