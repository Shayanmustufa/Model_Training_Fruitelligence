/**
 * Asset â€” reusable image primitive for Fruitelligence.
 *
 * Rules:
 *  - Explicit width + height â†’ prevents CLS.
 *  - Meaningful images get descriptive alt; decorative ones get alt="" + aria-hidden.
 *  - decoding="async" always; loading="lazy" by default.
 *  - Hero images: pass priority="high" â†’ switches to fetchpriority="high" + no lazy.
 *  - Decorative layers: pass decorative â†’ adds pointer-events-none + aria-hidden.
 *
 * Semantic data-* hooks (set by caller, forwarded to the <img>):
 *   data-hero, data-depth, data-float, data-sway, data-reveal
 */

import React from "react";

export interface AssetProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  /** Explicit pixel width â€” required to prevent layout shift */
  width: number;
  /** Explicit pixel height â€” required to prevent layout shift */
  height: number;
  /** Alt text. Pass empty string for decorative images. */
  alt: string;
  /**
   * When true:
   *  - adds aria-hidden="true"
   *  - adds pointer-events-none class
   *  - forces alt=""
   */
  decorative?: boolean;
  /**
   * When true:
   *  - adds fetchpriority="high" attribute
   *  - disables lazy loading
   */
  priority?: boolean;
  /** Additional className merged with internal classes */
  className?: string;
}

const Asset = React.forwardRef<HTMLImageElement, AssetProps>(
  (
    {
      width,
      height,
      alt,
      decorative = false,
      priority = false,
      className = "",
      ...rest
    },
    ref
  ) => {
    const effectiveAlt = decorative ? "" : alt;
    const ariaHidden = decorative ? true : undefined;
    const pointerClass = decorative ? "pointer-events-none select-none" : "";

    return (
      <img
        ref={ref}
        width={width}
        height={height}
        alt={effectiveAlt}
        aria-hidden={ariaHidden}
        decoding="async"
        loading={priority ? undefined : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        className={[pointerClass, className].filter(Boolean).join(" ")}
        {...rest}
      />
    );
  }
);

Asset.displayName = "Asset";

export default Asset;
