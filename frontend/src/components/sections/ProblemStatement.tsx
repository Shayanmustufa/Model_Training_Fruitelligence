"use client";

import React from "react";
import { useTranslations } from "next-intl";
import Asset from "@/components/ui/Asset";
import SectionWrapper from "../layout/SectionWrapper";
import Container from "../layout/Container";
import { Leaf } from "lucide-react";
import FoodLossEvidence from "./FoodLossEvidence";

/**
 * ProblemStatement — environmental case section.
 *
 * Added images:
 *   A_ceramic_bowl_of_sliced_fruits.webp  (health-bowl) — beside the content
 *   Seamless_soft_organic_blob_shapes.webp (bg-organic) — low-opacity bg fill
 *   A_curved_branch_with_five.webp (leaf-branch) — corner accent, data-sway
 */

export default function ProblemStatement() {
  const t = useTranslations("problemStatement");
  return (
    <SectionWrapper
      id="problem-statement"
      className="py-24 bg-background-light relative overflow-hidden"
    >
      {/* ── Organic background (very low opacity) ─────────────────────── */}
      <Asset
        src="/assets/hero/Seamless_soft_organic_blob_shapes.webp"
        alt=""
        decorative
        width={900}
        height={900}
        className="
          absolute top-0 right-0 -translate-y-1/4 translate-x-1/4
          w-[480px] h-[480px]
          opacity-[0.035] object-contain
          pointer-events-none
          asset-shadow
        "
        data-depth="0"
      />

      {/* ── Leaf accent (top-left) ─────────────────────────────────────── */}
      <Asset
        src="/assets/hero/A_curved_branch_with_five.webp"
        alt=""
        decorative
        width={260}
        height={260}
        className="
          absolute -top-8 -left-8 z-0
          w-[120px] h-[120px]
          sm:w-[180px] sm:h-[180px]
          opacity-20 object-contain rotate-[30deg]
          asset-shadow
        "
        data-sway
      />

      {/* Decorative background glow elements (original) */}
      <div className="absolute top-0 right-0 -mt-20 -mr-20 w-96 h-96 bg-primary/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 -mb-20 -ml-20 w-80 h-80 bg-accent/5 rounded-full blur-3xl pointer-events-none" />

      <Container className="relative z-10">
        <div className="max-w-4xl mx-auto text-center mb-12" data-reveal>
          <div className="inline-flex items-center justify-center p-3 bg-primary/10 rounded-2xl mb-6 border border-primary/20">
            <Leaf className="h-8 w-8 text-primary" />
          </div>
          <p className="font-body text-sm font-bold text-accent-deep uppercase tracking-widest mb-4">
            {t("eyebrow")}
          </p>
          <h2 className="font-display font-bold text-4xl md:text-5xl text-primary leading-tight mb-8">
            {t("title")}{" "}
            <span className="text-accent-deep">{t("brand")}</span>
          </h2>
        </div>

        {/* ── Two-column: text + health-bowl image ─────────────────────── */}
        <div
          className="
            max-w-5xl mx-auto flex flex-col lg:flex-row items-center gap-10 lg:gap-14
          "
          data-reveal
        >
          <div className="bg-surface border border-primary/15 rounded-3xl p-8 md:p-10 shadow-sm relative flex-1">
            <p className="font-body text-base md:text-lg text-foreground-muted leading-relaxed mb-6">
              {t("loss")}
            </p>
            <p className="font-body text-base md:text-lg text-foreground-muted leading-relaxed mb-6">
              {t("emissions")}
            </p>
            <div className="bg-primary/5 border-s-4 border-primary p-6 rounded-e-xl mt-8">
              <p className="font-body text-lg font-semibold text-primary leading-relaxed">
                {t("solution")}
              </p>
            </div>
          </div>

          {/* ── Health-bowl image ──────────────────────────────────────── */}
          <div className="shrink-0 flex flex-col items-center gap-4">
            <Asset
              src="/assets/hero/A_ceramic_bowl_of_sliced_fruits.webp"
              alt={t("imageAlt")}
              width={320}
              height={320}
              className="
                w-[200px] h-[200px]
                sm:w-[260px] sm:h-[260px]
                lg:w-[300px] lg:h-[300px]
                object-contain rounded-3xl shadow-md
                asset-shadow
              "
            />
            <p className="font-body text-xs text-foreground-muted text-center max-w-[200px]">
              {t("caption")}
            </p>
          </div>
        </div>
        <FoodLossEvidence />
      </Container>
    </SectionWrapper>
  );
}
