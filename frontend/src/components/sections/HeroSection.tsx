"use client";

import React from "react";
import { useTranslations } from "next-intl";
import Asset from "@/components/ui/Asset";
import SectionWrapper from "../layout/SectionWrapper";
import Container from "../layout/Container";

/**
 * HeroSection — landing-page hero.
 *
 * Images used (all from src/assets/hero/):
 *   • Fresh_fruits_arranged_with_leaves.webp  — hero-cluster (main visual)
 *   • A_single_whole_apple_with.webp          — fruit-apple   (depth-1 floater)
 *   • Single_Date.webp                        — fruit-date    (depth-1 floater)
 *   • A_single_banana.webp                    — fruit-banana  (depth-2 floater)
 *   • Guava_with_leaves.webp                  — fruit-guava   (depth-3 floater)
 *   • Seamless_soft_organic_blob_shapes.webp  — bg-organic    (section bg)
 *
 * Semantic hooks (no animation added here — Phase B):
 *   data-hero, data-depth, data-float, data-reveal
 *
 * Responsive floater visibility:
 *   mobile (390)  → 3 floaters visible (apple, date, banana)
 *   tablet (768)  → 5 floaters visible (+ guava on right)
 *   desktop (1440)→ all 5 floaters + positions spread wider
 */

export default function HeroSection() {
  const t = useTranslations("heroSection");
  return (
    <SectionWrapper
      id="hero"
      data-hero
      className="relative min-h-[100svh] flex items-center overflow-hidden bg-background-light"
    >
      {/* ── Organic background blob (very low opacity) ─────────────────── */}
      <Asset
        src="/assets/hero/Seamless_soft_organic_blob_shapes.webp"
        alt=""
        decorative
        width={1200}
        height={1200}
        className="
          absolute inset-0 w-full h-full object-cover
          opacity-[0.04] mix-blend-multiply
          asset-shadow
        "
        data-depth="0"
      />

      <Container className="relative z-10 py-28 md:py-36 lg:py-40">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">

          {/* ── Text block ─────────────────────────────────────────────── */}
          <div className="space-y-7 text-center lg:text-start" data-reveal>
            <p className="font-body text-xs font-bold text-accent-deep uppercase tracking-widest">
              {t("eyebrow")}
            </p>
            <h1 className="font-display font-bold text-5xl sm:text-6xl lg:text-7xl text-primary leading-[1.1]">
              {t("title")}{" "}
              <span className="text-accent-deep">{t("titleAccent")}</span>
            </h1>
            <p className="font-body text-base md:text-lg text-foreground-muted max-w-lg mx-auto lg:mx-0 leading-relaxed">
              {t("description")}
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center lg:justify-start pt-2">
              <a
                href="#classifier"
                id="hero-cta-classify"
                className="btn-primary text-center"
              >
                {t("classify")}
              </a>
              <a
                href="#audiences"
                id="hero-cta-learn"
                className="btn-secondary text-center"
              >
                {t("learn")}
              </a>
            </div>
            <p className="font-body text-xs font-semibold text-primary">
              {t("workingPrototype")}
            </p>
          </div>

          {/* ── Hero visual cluster + floaters ─────────────────────────── */}
          <div className="relative flex items-center justify-center h-[400px] sm:h-[480px] lg:h-[560px]">

            {/* Main hero cluster — always visible */}
            <Asset
              src="/assets/hero/Fresh_fruits_arranged_with_leaves.webp"
              alt={t("imageAlt")}
              priority
              width={520}
              height={520}
              className="
                relative z-20 w-[280px] h-[280px]
                sm:w-[360px] sm:h-[360px]
                lg:w-[460px] lg:h-[460px]
                object-contain drop-shadow-xl
                asset-shadow
              "
              data-hero
            />

            {/* ── Floater: apple (depth-1) — top-left ─────────── */}
            <Asset
              src="/assets/hero/A_single_whole_apple_with.webp"
              alt=""
              decorative
              width={120}
              height={120}
              className="
                absolute top-[5%] left-[0%] z-30
                w-16 h-16
                sm:w-20 sm:h-20
                lg:w-24 lg:h-24
                object-contain
                asset-shadow
              "
              data-depth="1"
              data-float
            />

            {/* ── Floater: date (depth-1) — bottom-right ────────── */}
            <Asset
              src="/assets/hero/Single_Date.webp"
              alt=""
              decorative
              width={110}
              height={110}
              className="
                absolute bottom-[8%] right-[2%] z-30
                w-14 h-14
                sm:w-18 sm:h-18
                lg:w-[5.5rem] lg:h-[5.5rem]
                object-contain
                asset-shadow
              "
              data-depth="1"
              data-float
            />

            {/* ── Floater: banana (depth-2) — bottom-left ────────── */}
            <Asset
              src="/assets/hero/A_single_banana.webp"
              alt=""
              decorative
              width={140}
              height={140}
              className="
                absolute bottom-[12%] left-[2%] z-30
                w-16 h-16
                sm:w-20 sm:h-20
                lg:w-[6.5rem] lg:h-[6.5rem]
                object-contain rotate-[20deg]
                asset-shadow
              "
              data-depth="2"
              data-float
            />

            {/* ── Floater: guava (depth-3) — top-right; hidden on mobile ─ */}
            <Asset
              src="/assets/hero/Guava_with_leaves.webp"
              alt=""
              decorative
              width={130}
              height={130}
              className="
                hidden sm:block
                absolute top-[10%] right-[2%] z-30
                w-20 h-20
                lg:w-[6rem] lg:h-[6rem]
                object-contain
                asset-shadow
              "
              data-depth="3"
              data-float
            />

          </div>
        </div>
      </Container>
    </SectionWrapper>
  );
}
