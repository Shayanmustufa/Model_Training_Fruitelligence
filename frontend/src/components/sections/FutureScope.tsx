"use client";

import React from "react";
import { useTranslations } from "next-intl";
import Asset from "@/components/ui/Asset";
import SectionWrapper from "../layout/SectionWrapper";
import Container from "../layout/Container";

/**
 * FutureScope — shows the freshness classification roadmap and the
 * marketplace/crate teaser.
 *
 * Images used (all from src/assets/hero/):
 *   Freshness strip (one per fruit):
 *     Four_views_of_the_same_apple.webp
 *     Four_views_of_the_same_banana.webp
 *     Four_views_of_the_same_guava.webp
 *   Marketplace teaser:
 *     A_rustic_wooden_crate_filled.webp   (crate)
 *   Divider accent:
 *     A_curved_branch_with_five.webp      (leaf-branch, data-sway)
 *
 * Semantic hooks: data-reveal, data-sway
 */

const freshnessStages = [
  {
    label: "fresh",
    colorClass: "text-primary",
    bgClass: "bg-fresh/10",
    borderClass: "border-fresh/30",
  },
  {
    label: "ripening",
    colorClass: "text-accent-deep",
    bgClass: "bg-ripening/10",
    borderClass: "border-ripening/30",
  },
  {
    label: "nearSpoilage",
    colorClass: "text-accent-deep",
    bgClass: "bg-near-spoilage/10",
    borderClass: "border-near-spoilage/30",
  },
  {
    label: "rotten",
    colorClass: "text-destructive",
    bgClass: "bg-rotten/10",
    borderClass: "border-rotten/30",
  },
];

interface FreshnessStripProps {
  src: string;
  fruitLabel: string;
}

function FreshnessStrip({ src, fruitLabel }: FreshnessStripProps) {
  const t = useTranslations("futureScope");
  return (
    <div className="flex flex-col items-center gap-3" data-reveal>
      <Asset
        src={src}
        alt={t("stripAlt", { fruit: t(fruitLabel) })}
        width={320}
        height={240}
        className="w-full max-w-[300px] h-auto rounded-2xl object-contain asset-shadow shadow-sm"
      />
      <p className="font-body text-sm font-semibold text-primary">{t(fruitLabel)}</p>
    </div>
  );
}

export default function FutureScope() {
  const t = useTranslations("futureScope");
  return (
    <SectionWrapper
      id="future-scope"
      className="relative py-24 bg-background-alt overflow-hidden"
    >
      {/* ── Leaf-branch corner accent (top-right) ─────────────────────── */}
      <Asset
        src="/assets/hero/A_curved_branch_with_five.webp"
        alt=""
        decorative
        width={340}
        height={340}
        className="
          absolute -top-12 -right-12 z-0
          w-[180px] h-[180px]
          sm:w-[240px] sm:h-[240px]
          lg:w-[320px] lg:h-[320px]
          opacity-30 object-contain
          asset-shadow
        "
        data-sway
      />

      {/* ── Leaf-branch corner accent (bottom-left) ───────────────────── */}
      <Asset
        src="/assets/hero/A_curved_branch_with_five.webp"
        alt=""
        decorative
        width={340}
        height={340}
        className="
          absolute -bottom-12 -left-12 z-0
          w-[160px] h-[160px]
          sm:w-[200px] sm:h-[200px]
          lg:w-[280px] lg:h-[280px]
          opacity-20 object-contain rotate-180
          asset-shadow
        "
        data-sway
      />

      <Container className="relative z-10">
        {/* ── Section header ─────────────────────────────────────────── */}
        <div className="text-center max-w-3xl mx-auto mb-14" data-reveal>
          <p className="font-body text-xs font-bold text-accent-deep uppercase tracking-widest">
            {t("eyebrow")}
          </p>
          <h2 className="font-display font-bold text-3xl md:text-4xl text-primary mt-3 mb-4">
            {t("title")}
          </h2>
          <p className="font-body text-base text-foreground-muted leading-relaxed">
            {t("description")}
          </p>
        </div>

        {/* ── Freshness stage legend ─────────────────────────────────── */}
        <p className="font-body text-xs font-semibold text-primary text-center mb-5">
          {t("modelPending")}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 mb-10">
          {freshnessStages.map((stage) => (
            <span
              key={t(stage.label)}
              className={`
                font-body text-xs font-bold uppercase tracking-wider
                px-4 py-1.5 rounded-full border
                ${stage.colorClass} ${stage.bgClass} ${stage.borderClass}
              `}
            >
              {t(stage.label)}
            </span>
          ))}
        </div>

        {/* ── Three-fruit concept illustration grid ───────────────────────────── */}
        <p className="font-body text-sm text-foreground-muted text-center max-w-3xl mx-auto mb-8">
          {t("conceptCaption")}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 md:gap-8">
          <FreshnessStrip
            src="/assets/hero/Four_views_of_the_same_apple.webp"
            fruitLabel="apple"
          />
          <FreshnessStrip
            src="/assets/hero/Four_views_of_the_same_banana.webp"
            fruitLabel="banana"
          />
          <FreshnessStrip
            src="/assets/hero/Four_views_of_the_same_guava.webp"
            fruitLabel="guava"
          />
        </div>

        {/* ── Divider ─────────────────────────────────────────────────── */}
        <div className="my-20 border-t border-border/50" />

        {/* ── Marketplace / crate teaser ─────────────────────────────── */}
        <div
          className="
            flex flex-col md:flex-row items-center gap-10 lg:gap-16
            bg-surface border border-border/30 rounded-3xl p-8 md:p-12
            shadow-sm
          "
          data-reveal
        >
          <Asset
            src="/assets/hero/A_rustic_wooden_crate_filled.webp"
            alt={t("crateAlt")}
            width={420}
            height={340}
            className="
              w-full max-w-[340px] md:max-w-[380px] h-auto
              rounded-2xl object-cover shadow-md
              asset-shadow
              shrink-0
            "
          />
          <div className="space-y-5 text-center md:text-start">
            <p className="font-body text-xs font-bold text-accent-deep uppercase tracking-widest">
              {t("marketEyebrow")}
            </p>
            <h3 className="font-display font-bold text-2xl md:text-3xl text-primary">
              {t("marketTitle")}
            </h3>
            <p className="font-body text-base text-foreground-muted leading-relaxed">
              {t("marketDescription")}
            </p>
          </div>
        </div>

      </Container>
    </SectionWrapper>
  );
}
