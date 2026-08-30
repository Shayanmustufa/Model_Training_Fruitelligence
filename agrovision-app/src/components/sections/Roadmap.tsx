"use client";

import React from "react";
import { CheckCircle2, RefreshCw, Calendar, Sparkles } from "lucide-react";
import SectionWrapper from "../layout/SectionWrapper";
import Container from "../layout/Container";

interface RoadmapPhase {
  phase: string;
  title: string;
  status: "completed" | "current" | "future";
  statusLabel: string;
  icon: React.ReactNode;
  timeline: string;
  milestones: string[];
}

export default function Roadmap() {
  const phases: RoadmapPhase[] = [
    {
      phase: "Phase 1",
      title: "Market Research & Baseline Collection",
      status: "completed",
      statusLabel: "Completed",
      icon: <CheckCircle2 className="h-5 w-5 text-success" />,
      timeline: "Q3 2025 - Q1 2026",
      milestones: [
        "Reviewed and synthesized academic literature to establish baseline metrics and methodologies for model training.",
        "Conducted a market analysis across Karachi’s key trading hubs to establish date pricing benchmarks and evaluate product availability.",
        "Built first-generation date classification image training dataset (2,000+ high-res images).",
      ],
    },
    {
      phase: "Phase 2",
      title: "AI Classifier Training & Web Platform Architecture",
      status: "current",
      statusLabel: "In Progress (Active)",
      icon: <RefreshCw className="h-5 w-5 text-accent animate-spin-slow" />,
      timeline: "Q2 2026 - Q4 2026",
      milestones: [
        "Training custom convolutional neural network (CNN) model for quality grading and size assessment.",
        "Developing the front-end web portal to support direct cooperative crop cataloging.",
        "Engineering the mockups and interactive simulations for direct feedback and testing.",
      ],
    },
    {
      phase: "Phase 3",
      title: "GIS Date Palm Digitization & Escrow Marketplace",
      status: "future",
      statusLabel: "Planned Future Work",
      icon: <Calendar className="h-5 w-5 text-primary-light" />,
      timeline: "Q1 2027 - Q3 2027",
      milestones: [
        "Deploying weather-proof RFID tags and QR registration plates across cooperative test orchards.",
        "Launching the smart escrow payment gateway and integrated transport logistics partnership.",
        "Publishing AI classification SDK for third-party agricultural inspection agents.",
      ],
    },
  ];

  return (
    <SectionWrapper id="roadmap" className="py-24 bg-background-light relative">
      <Container>
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <p className="font-body text-xs font-bold text-accent uppercase tracking-widest">Future Vision</p>
          <h2 className="font-display font-bold text-3xl sm:text-4xl text-primary mt-2">
            Project Roadmap & Milestone Timeline
          </h2>
          <p className="font-body text-sm md:text-base text-foreground-muted mt-3">
            Following a phased approach to digitize agriculture parameters and build supply-chain trust across Pakistani markets.
          </p>
        </div>

        {/* Timeline Stack */}
        <div className="max-w-4xl mx-auto relative before:absolute before:top-0 before:bottom-0 before:left-4 md:before:left-1/2 before:-translate-x-[1px] before:w-[2px] before:bg-border/20">
          {phases.map((item, index) => {
            const isEven = index % 2 === 0;
            return (
              <div
                key={item.phase}
                className={`relative flex flex-col md:flex-row md:items-start mb-16 last:mb-0 ${isEven ? "md:flex-row-reverse" : ""
                  }`}
              >
                {/* Timeline center node */}
                <div className="absolute left-4 md:left-1/2 -translate-x-[17px] md:-translate-x-[17px] z-10 w-9 h-9 rounded-full bg-white border-2 border-primary flex items-center justify-center shadow-sm">
                  {item.icon}
                </div>

                {/* Content Panel (Left or Right side on desktop) */}
                <div className="w-full md:w-1/2 pl-12 md:pl-0 md:px-8">
                  <div className="bg-white border border-border/10 rounded-2xl p-6 md:p-8 shadow-sm hover:shadow-md transition-shadow">
                    {/* Header Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/6 pb-4 mb-4">
                      <div>
                        <span className="font-body text-[10px] font-bold text-accent uppercase tracking-wider bg-accent/10 px-2.5 py-1 rounded-full">
                          {item.phase}
                        </span>
                        <h3 className="font-display font-semibold text-lg text-primary mt-1.5 leading-snug">
                          {item.title}
                        </h3>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-body text-foreground-muted mb-4 bg-background-alt/40 px-3 py-1.5 rounded-lg w-fit">
                      <Calendar className="h-3.5 w-3.5 text-primary-light" />
                      <span className="font-semibold">{item.timeline}</span>
                      <span className="text-border">•</span>
                      <span
                        className={`font-semibold ${item.status === "completed"
                            ? "text-success"
                            : item.status === "current"
                              ? "text-accent"
                              : "text-primary-light"
                          }`}
                      >
                        {item.statusLabel}
                      </span>
                    </div>

                    {/* Milestones list */}
                    <ul className="flex flex-col gap-2.5 font-body text-xs text-foreground-muted">
                      {item.milestones.map((milestone, mIdx) => (
                        <li key={mIdx} className="flex gap-2.5 items-start leading-relaxed">
                          <span className="text-accent shrink-0 mt-1.5">•</span>
                          <span>{milestone}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Empty Spacer column for desktop symmetry */}
                <div className="hidden md:block w-1/2" />
              </div>
            );
          })}
        </div>
      </Container>
    </SectionWrapper>
  );
}
