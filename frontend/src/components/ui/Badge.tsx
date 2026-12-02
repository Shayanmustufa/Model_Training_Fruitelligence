import * as React from "react";
import { cn } from "@/lib/utils";
import {
  Sprout,
  Sunrise,
  AlertTriangle,
  Skull,
  type LucideIcon,
} from "lucide-react";

/**
 * Badge
 *
 * Semantic variants:
 *   - Neutral:      default, outline, solid
 *   - Status:       success, destructive, warning
 *   - Origin:       local, imported (legacy `.badge-origin` style)
 *   - Freshness:    fresh, ripening, near-spoilage, rotten
 *
 * Freshness variants include an icon for immediate recognisability.
 */

export type BadgeVariant =
  | "default"
  | "outline"
  | "solid"
  | "success"
  | "destructive"
  | "warning"
  | "local"
  | "imported"
  | "fresh"
  | "ripening"
  | "near-spoilage"
  | "rotten";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  icon?: LucideIcon;
  dot?: boolean;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default:
    "bg-secondary text-foreground border border-border/40",
  outline:
    "bg-transparent text-foreground border border-border",
  solid:
    "bg-primary text-on-primary",
  success:
    "bg-success/12 text-primary border border-success/25",
  destructive:
    "bg-destructive/12 text-destructive border border-destructive/25",
  warning:
    "bg-ripening/15 text-accent-deep border border-ripening/30",
  local:
    "bg-primary/12 text-primary border border-primary/25",
  imported:
    "bg-accent/15 text-accent-deep border border-accent/30",
  fresh:
    "bg-fresh/12 text-primary border border-fresh/25",
  ripening:
    "bg-ripening/15 text-accent-deep border border-ripening/30",
  "near-spoilage":
    "bg-near-spoilage/15 text-accent-deep border border-near-spoilage/30",
  rotten:
    "bg-rotten/12 text-destructive border border-rotten/25",
};

/** Icons used automatically by freshness variants when no icon is passed. */
const FRESHNESS_ICONS: Partial<
  Record<BadgeVariant, LucideIcon>
> = {
  fresh: Sprout,
  ripening: Sunrise,
  "near-spoilage": AlertTriangle,
  rotten: Skull,
};

export const Badge: React.FC<BadgeProps> = ({
  variant = "default",
  icon: Icon,
  dot = false,
  className,
  children,
  ...rest
}) => {
  const AutoIcon = Icon ?? FRESHNESS_ICONS[variant];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-body text-xs font-bold",
        "px-2.5 py-1 leading-none tracking-wide uppercase",
        "backdrop-blur-sm transition-colors duration-150",
        VARIANT_CLASSES[variant],
        className
      )}
      {...rest}
    >
      {dot && (
        <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      )}
      {AutoIcon && <AutoIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {children}
    </span>
  );
};

export default Badge;
