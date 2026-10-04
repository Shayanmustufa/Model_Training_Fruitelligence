"use client";

import React from "react";
import { Scan, Cpu, ShoppingCart, TreePine, BarChart3, Globe } from "lucide-react";
import SectionWrapper from "../layout/SectionWrapper";
import Container from "../layout/Container";
import { BentoGrid, BentoGridItem } from "../layout/BentoGrid";
import { useLiveDemo } from "../layout/LiveDemoLayout";

export default function BentoFeatures() {
  const { isLiveDemo } = useLiveDemo();
  return (
    <SectionWrapper id="features" className="py-24 bg-background-alt/50 relative overflow-hidden">
      {/* Decorative Blur */}
      <div className="absolute top-1/2 left-[-10%] w-[350px] h-[350px] bg-primary/4 rounded-full blur-[100px] pointer-events-none" />

      <Container>
        <div className="text-center max-w-3xl mx-auto mb-16">
          <p className="font-body text-xs font-bold text-accent uppercase tracking-widest">Platform Core</p>
          <h2 className="font-display font-bold text-3xl sm:text-4xl text-primary mt-2">
            The Digital Pillars of Fruitelligence
          </h2>
          {!isLiveDemo && (
            <p className="font-body text-sm md:text-base text-foreground-muted mt-3">
              An end-to-end technological stack digitizing Pakistan&apos;s date value chain from cultivation to delivery.
            </p>
          )}
        </div>

        {isLiveDemo ? (
          /* Live Demo: compact horizontal pill strip — icon + title only */
          <div className="flex flex-wrap gap-3">
            {[
              { icon: <Scan className="h-4 w-4 text-primary" />, label: "AI Quality Assessment" },
              { icon: <TreePine className="h-4 w-4 text-primary" />, label: "Orchard Digitization" },
              { icon: <ShoppingCart className="h-4 w-4 text-primary" />, label: "B2B/B2C Marketplace" },
              { icon: <BarChart3 className="h-4 w-4 text-primary" />, label: "Price Intelligence" },
              { icon: <Globe className="h-4 w-4 text-primary" />, label: "Global Varieties" },
            ].map(({ icon, label }) => (
              <div
                key={label}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-border/10 bg-white/70 backdrop-blur-md shadow-sm"
              >
                <div className="bg-primary/10 w-7 h-7 rounded-lg flex items-center justify-center border border-primary/15 shrink-0">
                  {icon}
                </div>
                <span className="font-display font-semibold text-sm text-primary whitespace-nowrap">{label}</span>
              </div>
            ))}
          </div>
        ) : (
          /* Normal mode: original bento grid */
          <BentoGrid>
            {/* Main Feature: AI Classifier - Spans 2 cols */}
            <BentoGridItem colSpan="lg:col-span-2" rowSpan="row-span-2" className="flex flex-col justify-between">
              <div>
                <div className="bg-primary/10 w-12 h-12 rounded-xl flex items-center justify-center border border-primary/20 mb-6">
                  <Scan className="h-6 w-6 text-primary" />
                </div>
                <h3 className="font-display font-semibold text-xl md:text-2xl text-primary">
                  AI-Assisted Quality Assessment
                </h3>
                <p className="font-body text-sm md:text-base text-foreground-muted mt-3 leading-relaxed">
                  Empowering farmers to grade date quality instantly using computer vision classification. Our ML models detect moisture content, physical defects, skin blemishes, and size metrics, ensuring standardized pricing matches global standards.
                </p>
              </div>
              <div className="mt-8 border-t border-border/12 pt-4 flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-accent/10 border border-accent/20 text-accent font-body text-[11px] font-semibold">
                  <Cpu className="h-3 w-3" />
                  <span>CNN Image Model</span>
                </span>
                <span className="text-xs text-foreground-muted">Grade Ajwa, Rabbi, Kalmi & featured varieties instantly.</span>
              </div>
            </BentoGridItem>

            {/* Feature: GIS Tagging - Spans 1 col */}
            <BentoGridItem colSpan="col-span-1" rowSpan="row-span-2" className="flex flex-col justify-between bg-primary/5 border-primary/10">
              <div>
                <div className="bg-primary/15 w-12 h-12 rounded-xl flex items-center justify-center border border-primary/25 mb-6">
                  <TreePine className="h-6 w-6 text-primary" />
                </div>
                <h3 className="font-display font-semibold text-xl text-primary">
                  Orchard Digitization
                </h3>
                <p className="font-body text-sm text-foreground-muted mt-2.5 leading-relaxed">
                  Traceability from the palm. Geo-tagging individual trees with unique RFID/QR identifiers, providing telemetry and health parameters directly from orchard to table.
                </p>
              </div>
              <div className="mt-6 font-body text-xs font-semibold text-primary flex items-center gap-1 cursor-pointer hover:underline">
                <span>View live map demo</span>
                <span>→</span>
              </div>
            </BentoGridItem>

            {/* Feature: Marketplace - Spans 1 col */}
            <BentoGridItem colSpan="col-span-1" rowSpan="row-span-1" className="flex flex-col justify-between">
              <div className="flex gap-4">
                <div className="bg-primary/10 w-10 h-10 rounded-lg flex items-center justify-center border border-primary/15 shrink-0">
                  <ShoppingCart className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h3 className="font-display font-semibold text-lg text-primary">B2B/B2C Marketplace</h3>
                  <p className="font-body text-xs text-foreground-muted mt-1">
                    Connecting dates farmers directly with wholesalers, processors, and retailers.
                  </p>
                </div>
              </div>
            </BentoGridItem>

            {/* Feature: Price Intelligence - Spans 1 col */}
            <BentoGridItem colSpan="col-span-1" rowSpan="row-span-1" className="flex flex-col justify-between">
              <div className="flex gap-4">
                <div className="bg-primary/10 w-10 h-10 rounded-lg flex items-center justify-center border border-primary/15 shrink-0">
                  <BarChart3 className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h3 className="font-display font-semibold text-lg text-primary">Price Intelligence</h3>
                  <p className="font-body text-xs text-foreground-muted mt-1">
                    Eliminating middleman opacity by displaying crop yields, market rates, and export indexes.
                  </p>
                </div>
              </div>
            </BentoGridItem>

            {/* Feature: Variety Database - Spans 1 col */}
            <BentoGridItem colSpan="col-span-1" rowSpan="row-span-1" className="flex flex-col justify-between">
              <div className="flex gap-4">
                <div className="bg-primary/10 w-10 h-10 rounded-lg flex items-center justify-center border border-primary/15 shrink-0">
                  <Globe className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h3 className="font-display font-semibold text-lg text-primary">Global Varieties</h3>
                  <p className="font-body text-xs text-foreground-muted mt-1">
                    Database mapping domestic and imported dates with detailed specifications.
                  </p>
                </div>
              </div>
            </BentoGridItem>

          </BentoGrid>
        )}
      </Container>
    </SectionWrapper>
  );
}
