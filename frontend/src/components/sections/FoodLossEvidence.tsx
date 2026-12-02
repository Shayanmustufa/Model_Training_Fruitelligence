"use client";

import { ArrowUpRight, ShoppingBasket, Sprout } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Card, CardTitle } from "@/components/ui/Card";
import { foodLossEvidence } from "@/lib/foodLossEvidence";

export default function FoodLossEvidence() {
  const t = useTranslations("foodLossEvidence");
  const format = useFormatter();
  const percentage = (value: number) =>
    format.number(value / 100, { style: "percent", maximumFractionDigits: 1 });

  return (
    <div className="mx-auto mt-12 max-w-5xl">
      <div className="grid gap-5 md:grid-cols-2">
        {foodLossEvidence.map((evidence) => {
          const Icon = evidence.id === "beforeRetail" ? Sprout : ShoppingBasket;
          return (
            <Card key={evidence.id} className="flex flex-col text-start">
              <div className="mb-5 flex items-center gap-3">
                <Icon aria-hidden="true" className="h-6 w-6 shrink-0 text-primary" />
                <CardTitle>{t(evidence.titleTranslationKey)}</CardTitle>
              </div>
              <p className="mb-3 font-display text-5xl font-bold text-primary">
                {percentage(evidence.value)}
              </p>
              <p className="font-body text-base leading-relaxed text-foreground">
                {t(evidence.scopeTranslationKey)}
              </p>
              <p className="mt-3 font-body text-sm text-foreground-muted">
                {t("dataYear", { year: format.number(evidence.dataYear, { useGrouping: false }) })}
              </p>
              {evidence.householdShare !== undefined && (
                <p className="mt-4 rounded-xl border border-border bg-background-alt p-4 font-body text-sm leading-relaxed text-foreground">
                  {t("atConsumption.households", { percentage: percentage(evidence.householdShare) })}
                </p>
              )}
              <div className="mt-auto pt-5">
                <a
                  href={evidence.sourceUrl}
                  className="inline-flex items-center gap-2 rounded-md font-body text-sm font-semibold text-primary underline decoration-primary/40 underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span>{t("sourceLabel", { source: t(evidence.sourceTranslationKey) })}</span>
                  <ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0 rtl:-scale-x-100" />
                </a>
              </div>
            </Card>
          );
        })}
      </div>
      <p className="mt-5 font-body text-sm leading-relaxed text-foreground-muted">
        {t("scopeNote")}
      </p>
      <p className="mt-2 font-body text-sm leading-relaxed text-foreground-muted">
        {t("contextNote")}
      </p>
    </div>
  );
}
