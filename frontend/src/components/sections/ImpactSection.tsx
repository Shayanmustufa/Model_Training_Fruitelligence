"use client";

import React from "react";
import { useTranslations } from "next-intl";
import Asset from "@/components/ui/Asset";
import SectionWrapper from "../layout/SectionWrapper";
import Container from "../layout/Container";

/**
 * ImpactSection — sustainability & SDG section.
 *
 * Images used:
 *   A_small_round_globe_made.webp   (impact-globe)
 *   A_curved_branch_with_five.webp  (leaf-branch section divider, data-sway)
 *
 * Semantic hooks: data-reveal, data-sway
 *
 * SDG content sourced from docs/scope.md § 4.
 */

const sdgRows = [
  {
    goal: "12",
    color: "text-accent-deep",
    bg: "bg-ripening/10",
    border: "border-ripening/20",
  },
  {
    goal: "2",
    color: "text-primary",
    bg: "bg-fresh/10",
    border: "border-fresh/20",
  },
  {
    goal: "3",
    color: "text-primary",
    bg: "bg-primary/10",
    border: "border-primary/20",
  },
  {
    goal: "9",
    color: "text-accent-deep",
    bg: "bg-accent/10",
    border: "border-accent/20",
  },
  {
    goal: "13",
    color: "text-accent-deep",
    bg: "bg-near-spoilage/10",
    border: "border-near-spoilage/20",
  },
];

export default function ImpactSection() {
  const t = useTranslations("impactSection");
  return (
    <SectionWrapper
      id="impact"
      className="relative py-24 bg-background-light overflow-hidden"
    >
      {/* ── Leaf-branch top divider ────────────────────────────────────── */}
      <div className="absolute top-0 left-0 right-0 flex justify-center -translate-y-1/2 z-10">
        <Asset
          src="/assets/hero/A_curved_branch_with_five.webp"
          alt=""
          decorative
          width={320}
          height={120}
          className="w-[200px] sm:w-[280px] lg:w-[320px] h-auto opacity-40 object-contain asset-shadow"
          data-sway
        />
      </div>

      <Container className="relative z-10">
        {/* ── Section header + globe ─────────────────────────────────── */}
        <div
          className="
            flex flex-col lg:flex-row items-center gap-10 lg:gap-16 mb-16
          "
          data-reveal
        >
          <div className="shrink-0 flex flex-col items-center gap-4">
            <Asset
              src="/assets/hero/A_small_round_globe_made.webp"
              alt={t("globeAlt")}
              width={380}
              height={380}
              className="
                w-[200px] h-[200px]
                sm:w-[260px] sm:h-[260px]
                lg:w-[320px] lg:h-[320px]
                object-contain rounded-full shadow-lg
                asset-shadow
              "
            />
          </div>

          <div className="text-center lg:text-start space-y-5">
            <p className="font-body text-xs font-bold text-accent-deep uppercase tracking-widest">
              {t("eyebrow")}
            </p>
            <h2 className="font-display font-bold text-3xl md:text-4xl text-primary">
              {t("title")}
            </h2>
            <p className="font-body text-base text-foreground-muted leading-relaxed max-w-xl">
              {t("description")}
            </p>
          </div>
        </div>

        {/* ── SDG grid ───────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {sdgRows.map((sdg) => (
            <div
              key={t("goalLabel", { number: sdg.goal })}
              className={`
                rounded-2xl border p-5 space-y-2
                ${sdg.bg} ${sdg.border}
              `}
              data-reveal
            >
              <span
                className={`font-body text-xs font-bold uppercase tracking-widest ${sdg.color}`}
              >
                {t("goalLabel", { number: sdg.goal })}
              </span>
              <h3 className="font-display font-semibold text-base text-primary">
                {t(`goal${sdg.goal}Name`)}
              </h3>
              <p className="font-body text-sm text-foreground-muted leading-relaxed">
                {t(`goal${sdg.goal}Contribution`)}
              </p>
            </div>
          ))}
        </div>
      </Container>
    </SectionWrapper>
  );
}
