"use client";

import React from "react";
import { useTranslations } from "next-intl";
import SectionWrapper from "../layout/SectionWrapper";
import Container from "../layout/Container";

export default function DatasetVideo() {
  const t = useTranslations("datasetVideo");
  const tVideo = useTranslations("video");
  return (
    <SectionWrapper id="dataset-video" className="py-24 bg-background-light relative overflow-hidden">
      <Container>
        <div className="text-center max-w-3xl mx-auto mb-12">
          <p className="font-body text-xs font-bold text-accent uppercase tracking-widest">
            {t("behindScenes")}
          </p>
          <h2 className="font-display font-bold text-3xl sm:text-4xl text-primary mt-2">
            {t("title")}
          </h2>
          <p className="font-body text-sm md:text-base text-foreground-muted mt-3">
            {t("description")}
          </p>
        </div>

        <div className="max-w-4xl mx-auto">
          <div className="relative rounded-3xl overflow-hidden border border-border/10 bg-gradient-to-br from-primary/5 to-accent/5 shadow-sm aspect-video">
            <video
              className="w-full h-full object-cover"
              controls
              playsInline
              preload="metadata"
              poster="/videos/Datasetcover.jpg"
            >
              <source src="/videos/Dataset-vid.mp4" type="video/mp4" />
              {tVideo("unsupported")}
            </video>
          </div>
        </div>
      </Container>
    </SectionWrapper>
  );
}
