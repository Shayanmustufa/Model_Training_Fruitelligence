"use client";

import React, { useState } from "react";
import { Heart, Activity, ShieldAlert, Sparkles, Coffee, Droplet, Layers, HelpCircle } from "lucide-react";
import SectionWrapper from "../layout/SectionWrapper";
import Container from "../layout/Container";
import { useLiveDemo } from "../layout/LiveDemoLayout";

interface TabItem {
  icon: React.ReactNode;
  title: string;
  description: string;
}

export default function HealthUses() {
  const { isLiveDemo } = useLiveDemo();
  const [activeTab, setActiveTab] = useState<"medicinal" | "industrial" | "niche">("medicinal");

  const medicinalItems: TabItem[] = [
    {
      icon: <Heart className="h-6 w-6 text-accent" />,
      title: "Cardiovascular Health",
      description: "Dates contain high levels of potassium and magnesium, which help regulate blood pressure. Rich in antioxidants like carotenoids and phenolic acid, which reduce arterial inflammation.",
    },
    {
      icon: <Activity className="h-6 w-6 text-accent" />,
      title: "Low Glycemic Index (GI)",
      description: "Despite their rich caramel sweetness, dates have a low glycemic index. Their high fiber content slows carbohydrate absorption, preventing dangerous spikes in blood glucose levels.",
    },
    {
      icon: <ShieldAlert className="h-6 w-6 text-accent" />,
      title: "Iron Density & Digestive Wellness",
      description: "An exceptional organic source of iron, helping combat anemia and boost energy. Packed with insoluble fiber that supports digestive health and fuels beneficial gut microbiomes.",
    },
  ];

  const industrialItems: TabItem[] = [
    {
      icon: <Coffee className="h-6 w-6 text-accent" />,
      title: "Date Seed Coffee",
      description: "Orchard waste to premium export. Date seeds are roasted and ground to create a caffeine-free coffee alternative packed with antioxidants and offering a deep, toasted profile.",
    },
    {
      icon: <Droplet className="h-6 w-6 text-accent" />,
      title: "Skincare Seed Oil",
      description: "Cold-pressed date seed oil is rich in oleic, linoleic, and lauric fatty acids. Highly valued in organic skincare cosmetics for its skin-barrier repair and hydration properties.",
    },
    {
      icon: <Layers className="h-6 w-6 text-accent" />,
      title: "Date Syrup, Paste & Bio-Feed",
      description: "Industrial-grade dates are processed into natural sweeteners, organic date sugar, and fiber-rich pastes. Remaining biomass is repurposed into high-nutrient organic livestock bio-feed.",
    },
  ];

  const nicheItems: TabItem[] = [
    {
      icon: <Sparkles className="h-6 w-6 text-accent" />,
      title: "Date Vinegar",
      description: "A traditional fermented product rich in acetic acid, vitamins, and minerals. Used both as a gourmet culinary ingredient and an organic preservative.",
    },
    {
      icon: <HelpCircle className="h-6 w-6 text-accent" />,
      title: "Date Sugar & Flour",
      description: "Dehydrated, finely ground dates that serve as a direct, unrefined, whole-food replacement for cane sugar, preserving all the original dietary fiber and minerals.",
    },
  ];

  return (
    <SectionWrapper id="health-uses" className="py-24 bg-background-alt relative">
      {/* Decorative Wave SVG Top Divider */}
      <div className="absolute top-0 left-0 w-full overflow-hidden leading-none">
        <svg
          viewBox="0 0 1200 120"
          preserveAspectRatio="none"
          className="relative block w-full h-[30px] text-background-light fill-current"
        >
          <path d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V120H0V0C26.9,8.75,57.05,18.3,88.43,26.85,152.05,44.15,223,67.73,321.39,56.44Z" />
        </svg>
      </div>

      <Container className="pt-8">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <p className="font-body text-xs font-bold text-accent uppercase tracking-widest">Ecosystem Benefits</p>
          <h2 className="font-display font-bold text-3xl sm:text-4xl text-primary mt-2">
            Uses, Nutrition & Health Benefits
          </h2>
          {!isLiveDemo && (
            <p className="font-body text-sm md:text-base text-foreground-muted mt-3">
              Beyond direct consumption, the date palm tree serves as an industrial powerhouse for wellness, cosmetic, and sustainable bio-products.
            </p>
          )}
        </div>

        {/* Tab Buttons */}
        <div className="flex flex-wrap justify-center gap-3 mb-12">
          {(
            [
              { id: "medicinal", label: "Medicinal & Nutritional" },
              { id: "industrial", label: "Industrial & Upcycling" },
              { id: "niche", label: "Niche Products" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`font-body text-xs sm:text-sm font-semibold px-5 py-3 rounded-xl border transition-all duration-200 cursor-pointer ${
                activeTab === tab.id
                  ? "bg-primary border-primary text-white shadow-md"
                  : "bg-white border-border/10 text-primary hover:bg-primary/5"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Contents */}
        <div className="max-w-4xl mx-auto">
          {activeTab === "medicinal" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {medicinalItems.map((item, i) => (
                <div key={i} className="bg-white border border-border/10 rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow">
                  <div className="bg-accent/10 w-12 h-12 rounded-xl flex items-center justify-center border border-accent/20 mb-5">
                    {item.icon}
                  </div>
                  <h3 className="font-display font-semibold text-lg text-primary">{item.title}</h3>
                  {!isLiveDemo && (
                    <p className="font-body text-xs text-foreground-muted mt-2 leading-relaxed">
                      {item.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {activeTab === "industrial" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {industrialItems.map((item, i) => (
                <div key={i} className="bg-white border border-border/10 rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow">
                  <div className="bg-accent/10 w-12 h-12 rounded-xl flex items-center justify-center border border-accent/20 mb-5">
                    {item.icon}
                  </div>
                  <h3 className="font-display font-semibold text-lg text-primary">{item.title}</h3>
                  <p className="font-body text-xs text-foreground-muted mt-2 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          )}

          {activeTab === "niche" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-2xl mx-auto">
              {nicheItems.map((item, i) => (
                <div key={i} className="bg-white border border-border/10 rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow">
                  <div className="bg-accent/10 w-12 h-12 rounded-xl flex items-center justify-center border border-accent/20 mb-5">
                    {item.icon}
                  </div>
                  <h3 className="font-display font-semibold text-lg text-primary">{item.title}</h3>
                  <p className="font-body text-xs text-foreground-muted mt-2 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </Container>
    </SectionWrapper>
  );
}
