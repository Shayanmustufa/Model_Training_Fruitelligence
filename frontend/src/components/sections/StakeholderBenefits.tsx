"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import Container from "@/components/layout/Container";
import SectionWrapper from "@/components/layout/SectionWrapper";
import Asset from "@/components/ui/Asset";

const action = "inline-flex min-h-11 w-fit items-center rounded-lg border border-white/75 bg-black/20 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const status = "inline-flex w-fit rounded-full border border-white/60 bg-black/35 px-3 py-1 text-xs font-semibold text-white";
const copy = "max-w-2xl text-sm leading-relaxed text-white sm:text-base";

const photos = {
  consumer: { height: 536, position: "object-[62%_center]" },
  grower: { height: 717, position: "object-[32%_center]" },
  buyer: { height: 717, position: "object-[33%_center]" },
  admin: { height: 536, position: "object-[47%_center]" },
} as const;
type Photo = keyof typeof photos;

function AudienceCard({ name, children }: { name: Photo; children: ReactNode }) {
  const photo = photos[name];
  return <article className="relative isolate flex min-h-[26rem] min-w-0 flex-col justify-end overflow-hidden rounded-2xl bg-background-dark p-6 text-white sm:p-8">
    <Asset src={`/assets/audiences/${name}-960.webp`}
      srcSet={`/assets/audiences/${name}-480.webp 480w, /assets/audiences/${name}-960.webp 960w, /assets/audiences/${name}-1440.webp 1440w`}
      sizes="(min-width: 1024px) 45vw, 100vw" width={960} height={photo.height}
      alt="" decorative className={`absolute inset-0 h-full w-full object-cover ${photo.position}`} />
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black/70" />
    <div className="relative z-10 flex flex-col gap-4">{children}</div>
  </article>;
}

export default function StakeholderBenefits({ previewAvailable }: { previewAvailable: boolean }) {
  const t = useTranslations("audiences");
  const platform = useTranslations("platformAccess");

  return <SectionWrapper id="audiences" aria-labelledby="audiences-title" className="bg-background-alt py-16 sm:py-24">
    <Container>
      <div className="max-w-3xl">
        <h2 id="audiences-title" className="font-display text-3xl font-bold leading-tight text-primary sm:text-4xl">{t("title")}</h2>
        <p className="mt-4 text-base leading-relaxed text-foreground-muted">{t("intro")}</p>
        <Link href="/ecosystem" className="btn-secondary mt-5 inline-flex min-h-11 w-fit items-center rounded-lg px-4 focus-ring-custom">{platform("ecosystem.action")}</Link>
      </div>

      <div className="mt-10 grid gap-5 lg:grid-cols-2 lg:items-stretch">
        <AudienceCard name="consumer">
          <h3 className="font-display text-2xl font-semibold text-white sm:text-3xl">{t("consumers.title")}</h3>
          <span className={status}>{t("status.availableNow")}</span>
          <p className={copy}>{t("consumers.benefit")}</p>
          <a href="#classifier" className={action}>{t("tryClassifier")}</a>
        </AudienceCard>

        <AudienceCard name="grower">
          <h3 className="font-display text-2xl font-semibold text-white sm:text-3xl">{t("growersTitle")}</h3>
          <span className={status}>{t("status.interactiveDemonstration")}</span>
          <p className={copy}>{t("growersIntro")}</p>
          <div className="space-y-5">
            <div><h4 className="font-semibold text-white">{t("orchardOwners.title")}</h4><p className={`${copy} mt-1`}>{t("orchardOwners.benefit")}</p>{previewAvailable && <Link href="/operations-preview?view=dashboard" className={`${action} mt-3`}>{t("openDashboard")}</Link>}</div>
            <div className="border-t border-white/40 pt-4"><h4 className="font-semibold text-white">{t("farmers.title")}</h4><p className={`${copy} mt-1`}>{t("farmers.benefit")}</p>{previewAvailable && <Link href="/operations-preview?view=assistant" className={`${action} mt-3`}>{t("openAssistant")}</Link>}</div>
            <div className="border-t border-white/40 pt-4"><h4 className="font-semibold text-white">{platform("geofencing.title")}</h4><p className={`${copy} mt-1`}>{platform("geofencing.description")}</p>
              {previewAvailable ? <Link href="/operations-preview" className={`${action} mt-3`}>{platform("geofencing.action")}</Link> : <p className="mt-3 text-sm font-semibold text-white">{platform("unavailable")}</p>}</div>
          </div>
        </AudienceCard>

        <AudienceCard name="buyer">
          <h3 className="font-display text-2xl font-semibold text-white sm:text-3xl">{t("buyers.title")}</h3>
          <span className={status}>{t("status.plannedCapability")}</span>
          <p className={copy}>{t("buyers.benefit")}</p>
        </AudienceCard>

        <AudienceCard name="admin">
          <h3 className="font-display text-2xl font-semibold text-white sm:text-3xl">{platform("admin.title")}</h3>
          <p className={copy}>{platform("admin.description")}</p>
          <Link href="/admin/login" className={action}>{platform("admin.action")}</Link>
        </AudienceCard>
      </div>
    </Container>
  </SectionWrapper>;
}
