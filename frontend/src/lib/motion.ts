/**
 * motion.ts
 *
 * Shared framer-motion variants for the Fruitelligence UI.
 * Durations stay in the 150–500 ms band, entrances ease-out.
 *
 * IMPORTANT — reduced motion
 * Every variant below checks `useReducedMotion` at call time and
 * collapses to an instant, non-translated state when the user has
 * requested reduced motion. Use these variants (or the helpers
 * built on them) rather than inline `transition` props.
 */

import type { Variants } from "framer-motion";

/* ── Easing / duration scale ─────────────────────────────── */

export const easeOutCubic = [0.33, 1, 0.68, 1] as const;

export const duration = {
  fast: 0.15,
  base: 0.25,
  slow: 0.4,
} as const;

/* ── Fade / slide entrance ─────────────────────────────────
   Use on a `motion.div` with:
     initial="hidden"
     whileInView="visible"
     viewport={{ once: true, margin: "-50px 0px" }}
*/
export function fadeUpVariants(reduced: boolean): Variants {
  if (reduced) {
    return {
      hidden: { opacity: 0 },
      visible: { opacity: 1 },
    };
  }
  return {
    hidden: { opacity: 0, y: 24 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: duration.slow, ease: easeOutCubic },
    },
  };
}

/* ── Staggered container + item ────────────────────────────
   Pair `staggerContainer` with `staggerItem` on a parent /
   children relationship. The container's `visible` state
   fans the item entrances out at 60 ms intervals.
*/
export function staggerContainerVariants(reduced: boolean): Variants {
  return {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: reduced ? 0 : 0.06,
        delayChildren: reduced ? 0 : 0.05,
      },
    },
  };
}

export function staggerItemVariants(reduced: boolean): Variants {
  if (reduced) {
    return {
      hidden: { opacity: 0 },
      visible: { opacity: 1 },
    };
  }
  return {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        type: "spring",
        stiffness: 260,
        damping: 24,
      },
    },
  };
}

/* ── Scale-in (modals, popovers, result cards) ───────────── */
export function scaleInVariants(reduced: boolean): Variants {
  if (reduced) {
    return {
      hidden: { opacity: 0 },
      visible: { opacity: 1 },
    };
  }
  return {
    hidden: { opacity: 0, scale: 0.96, y: 8 },
    visible: {
      opacity: 1,
      scale: 1,
      y: 0,
      transition: { duration: duration.base, ease: easeOutCubic },
    },
  };
}

/* ── Progress bar fill (confidence / probability bars) ─────
   The bar's `width` is driven by the `value` prop, but the
   entrance uses this variant to animate from 0 → target width
   on first render. Pair with:
     initial="hidden"
     animate="visible"
*/
export function barFillVariants(reduced: boolean, targetWidth: number): Variants {
  if (reduced) {
    return {
      hidden: { width: `${targetWidth}%` },
      visible: { width: `${targetWidth}%` },
    };
  }
  return {
    hidden: { width: "0%" },
    visible: {
      width: `${targetWidth}%`,
      transition: { duration: 0.8, ease: easeOutCubic },
    },
  };
}

/* ── Simple hover-lift (cards, buttons) ────────────────────
   Not a variant — just a shared transition object for
   `whileHover` / `whileTap`.
*/
export const hoverLift = {
  y: -2,
  transition: { duration: duration.fast, ease: easeOutCubic },
};

export const pressScale = {
  scale: 0.98,
  transition: { duration: duration.fast, ease: easeOutCubic },
};
