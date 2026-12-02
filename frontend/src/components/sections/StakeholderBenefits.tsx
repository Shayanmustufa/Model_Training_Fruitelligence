"use client";

import { Apple, ArrowRight, MessageCircle, Store, Trees } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import Container from "@/components/layout/Container";
import SectionWrapper from "@/components/layout/SectionWrapper";
import { Badge } from "@/components/ui/Badge";
import { Card, CardTitle } from "@/components/ui/Card";

const audiences = [
  { id: "consumers", icon: Apple, status: "availableNow" },
  { id: "orchardOwners", icon: Trees, status: "interactiveDemonstration" },
  { id: "farmers", icon: MessageCircle, status: "interactiveDemonstration" },
  { id: "buyers", icon: Store, status: "plannedCapability" },
] as const;

export default function StakeholderBenefits() {
  const t = useTranslations("audiences");

  return (
    <SectionWrapper id="audiences" aria-labelledby="audiences-title" className="bg-background-alt py-20 sm:py-24">
      <Container>
        <div className="mx-auto mb-12 max-w-3xl text-center">
          <p className="mb-4 font-body text-sm font-bold uppercase tracking-widest text-accent-deep">
            {t("eyebrow")}
          </p>
          <h2 id="audiences-title" className="mb-5 font-display text-3xl font-bold text-primary sm:text-4xl">
            {t("title")}
          </h2>
          <p className="font-body text-base leading-relaxed text-foreground-muted">
            {t("intro")}
          </p>
        </div>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {audiences.map(({ id, icon: Icon, status }) => (
            <Card key={id} className="flex h-full flex-col text-start">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Icon aria-hidden="true" className="h-6 w-6" />
              </div>
              <Badge variant={id === "consumers" ? "success" : "outline"} className="mb-4 self-start whitespace-normal leading-relaxed">
                {t(`status.${status}`)}
              </Badge>
              <CardTitle className="mb-3">{t(`${id}.title`)}</CardTitle>
              <p className="mb-3 font-body text-sm leading-relaxed text-foreground-muted">
                {t(`${id}.challenge`)}
              </p>
              <p className="font-body text-sm leading-relaxed text-foreground">
                {t(`${id}.benefit`)}
              </p>
              {id === "consumers" && (
                <div className="mt-auto pt-5">
                  <a href="#classifier" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 py-2 font-body text-sm font-semibold text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface">
                    {t("tryClassifier")}
                    <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 rtl:rotate-180" />
                  </a>
                </div>
              )}
              {(id === "orchardOwners" || id === "farmers") && (
                <div className="mt-auto pt-5">
                  <Link href={id === "orchardOwners" ? "/showcase#dashboard" : "/showcase#assistant"} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-primary px-4 py-2 font-body text-sm font-semibold text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface">
                    {t(id === "orchardOwners" ? "openDashboard" : "openAssistant")}
                    <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 rtl:rotate-180" />
                  </Link>
                </div>
              )}
            </Card>
          ))}
        </div>
      </Container>
    </SectionWrapper>
  );
}
