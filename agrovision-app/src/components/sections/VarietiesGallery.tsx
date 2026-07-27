"use client";

import React, { useState } from "react";
import { Filter, MapPin, Sparkles, DollarSign } from "lucide-react";
import SectionWrapper from "../layout/SectionWrapper";
import Container from "../layout/Container";

interface DateVariety {
  name: string;
  type: "pakistani" | "iranian" | "saudi";
  origin: string;
  description: string;
  taste: string;
  texture: string;
  priceRange: string;
  avgPrice: string;
  marketSource: string;
  imagePlaceholder: string;
}

export default function VarietiesGallery() {
  const [filter, setFilter] = useState<"all" | "pakistani" | "iranian" | "saudi">("all");

  const varieties: DateVariety[] = [
    // Pakistani Varieties
    {
      name: "Aseel",
      type: "pakistani",
      origin: "Sindh, Pakistan",
      description: "Local Sindh variety with a chewy texture and moderate sweetness; the most affordable domestic option surveyed.",
      taste: "Moderate sweetness",
      texture: "Semi-dry & chewy",
      priceRange: "PKR 400 – 680 / kg",
      avgPrice: "~540",
      marketSource: "Water Pump & Empress Market",
      imagePlaceholder: "/placeholder-aseel.jpg",
    },
    {
      name: "Rabbi",
      type: "pakistani",
      origin: "Balochistan, Pakistan",
      description: "Medium-soft texture with mild sweetness; a mid-range local favorite from Balochistan.",
      taste: "Mild sweetness",
      texture: "Medium-soft",
      priceRange: "PKR 650 – 1,200 / kg",
      avgPrice: "~780",
      marketSource: "Water Pump & Empress Market",
      imagePlaceholder: "/placeholder-rabbi.jpg",
    },
    {
      name: "Begum Jangi",
      type: "pakistani",
      origin: "Balochistan, Pakistan",
      description: "Highly valued variety from the Panjgur oasis. Large size, thin skin, and delightful sweetness.",
      taste: "Mildly sweet with honey notes",
      texture: "Soft & melting",
      priceRange: "PKR 450 – 650 / kg",
      avgPrice: "~550",
      marketSource: "Not surveyed",
      imagePlaceholder: "/placeholder-begum-jangi.jpg",
    },
    {
      name: "Dhakki",
      type: "pakistani",
      origin: "D.I. Khan, Pakistan",
      description: "A premium, large-sized domestic variety. Known for its fleshy pulp, rich color, and delicate harvest process.",
      taste: "Deep butterscotch sweetness",
      texture: "Very soft & fleshy",
      priceRange: "PKR 600 – 800 / kg",
      avgPrice: "~700",
      marketSource: "Not surveyed",
      imagePlaceholder: "/placeholder-dhakki.jpg",
    },
    // Iranian Varieties
    {
      name: "Zahedi",
      type: "iranian",
      origin: "Iran",
      description: "Semi-dry, light golden-brown, firm texture with a mildly astringent taste. The most common everyday date in Karachi markets.",
      taste: "Mildly astringent",
      texture: "Semi-dry & firm",
      priceRange: "PKR 400 – 800 / kg",
      avgPrice: "~625",
      marketSource: "Water Pump & Empress Market",
      imagePlaceholder: "/placeholder-zahedi.jpg",
    },
    {
      name: "Mazafati",
      type: "iranian",
      origin: "Iran (Bam)",
      description: "Soft and moist, dark brown to black, sweet with a slight tang. A step up from Zahedi in richness.",
      taste: "Sweet with slight tang",
      texture: "Soft & moist",
      priceRange: "PKR 500 – 800 / kg",
      avgPrice: "~635",
      marketSource: "Water Pump & Empress Market",
      imagePlaceholder: "/placeholder-mazafati.jpg",
    },
    // Saudi Varieties
    {
      name: "Kalmi",
      type: "saudi",
      origin: "Saudi Arabia",
      description: "Long, slender dates, semi-dry with a caramel-toned flesh.",
      taste: "Caramel-toned",
      texture: "Semi-dry & slender",
      priceRange: "PKR 2,600 – 3,200 / kg",
      avgPrice: "~2,970",
      marketSource: "Water Pump & Empress Market",
      imagePlaceholder: "/placeholder-kalmi.jpg",
    },
    {
      name: "Sukkari",
      type: "saudi",
      origin: "Saudi Arabia",
      description: "Soft, very sweet, with a flaky, sugary texture. A popular gifting date.",
      taste: "Very sweet & sugary",
      texture: "Soft & flaky",
      priceRange: "PKR 2,600 – 3,600 / kg",
      avgPrice: "~3,030",
      marketSource: "Water Pump & Empress Market",
      imagePlaceholder: "/placeholder-sukkari.jpg",
    },
    {
      name: "Mabkhani",
      type: "saudi",
      origin: "Saudi Arabia",
      description: "Soft, buttery texture with a deep, mellow sweetness.",
      taste: "Deep, mellow sweetness",
      texture: "Soft & buttery",
      priceRange: "PKR ~1,600 / kg",
      avgPrice: "~1,600",
      marketSource: "Water Pump Market",
      imagePlaceholder: "/placeholder-mabkhani.jpg",
    },
    {
      name: "Ajwa",
      type: "saudi",
      origin: "Saudi Arabia (Madinah)",
      description: "Dark, soft, dense flesh with a rich flavor; carries religious and cultural significance as the 'Prophet's date.'",
      taste: "Rich, prune-like",
      texture: "Dense & soft",
      priceRange: "PKR 900 – 4,000 / kg",
      avgPrice: "~3,300",
      marketSource: "Water Pump & Empress Market",
      imagePlaceholder: "/placeholder-ajwa.jpg",
    },
    {
      name: "Mabroom",
      type: "saudi",
      origin: "Saudi Arabia",
      description: "Firm, elongated, semi-dry with mild sweetness; a common everyday-premium choice.",
      taste: "Mild sweetness",
      texture: "Firm & elongated",
      priceRange: "PKR 900 – 4,000 / kg",
      avgPrice: "~3,390",
      marketSource: "Water Pump & Empress Market",
      imagePlaceholder: "/placeholder-mabroom.jpg",
    },
    {
      name: "Amber",
      type: "saudi",
      origin: "Saudi Arabia",
      description: "Large, soft, golden-brown dates with a mild flavor.",
      taste: "Mild & gentle",
      texture: "Soft & large",
      priceRange: "PKR 2,600 – 4,800 / kg",
      avgPrice: "~4,000",
      marketSource: "Water Pump & Empress Market",
      imagePlaceholder: "/placeholder-amber.jpg",
    },
  ];

  const filteredVarieties = varieties.filter(
    (item) => filter === "all" || item.type === filter
  );

  const filterTabs: { label: string; value: "all" | "pakistani" | "iranian" | "saudi" }[] = [
    { label: "All Varieties", value: "all" },
    { label: "Pakistani", value: "pakistani" },
    { label: "Iranian", value: "iranian" },
    { label: "Saudi", value: "saudi" },
  ];

  const typeLabels: Record<string, { label: string; class: string }> = {
    pakistani: { label: "Pakistani", class: "badge-origin--local" },
    iranian: { label: "Iranian", class: "badge-origin--imported" },
    saudi: { label: "Saudi Premium", class: "badge-origin--imported" },
  };

  return (
    <SectionWrapper id="varieties" className="py-24 bg-background-light relative">
      <Container>
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-16">
          <div className="max-w-2xl">
            <p className="font-body text-xs font-bold text-accent uppercase tracking-widest">Varieties Database</p>
            <h2 className="font-display font-bold text-3xl sm:text-4xl text-primary mt-2">
              Global & Local Date Cultivars
            </h2>
            <p className="font-body text-sm md:text-base text-foreground-muted mt-3">
              Explore regional Pakistani specialties alongside imported Iranian and Saudi dates. Pricing data sourced from the Karachi Dates Market Survey.
            </p>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 bg-background-alt/80 p-1.5 rounded-xl border border-border/10 self-start flex-wrap">
            {filterTabs.map((tab) => (
              <button
                key={tab.value}
                onClick={() => setFilter(tab.value)}
                className={`font-body text-xs md:text-sm font-semibold px-4 py-2 rounded-lg transition-all duration-200 cursor-pointer ${
                  filter === tab.value
                    ? "bg-primary text-white shadow-sm"
                    : "text-primary hover:bg-primary/5"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {filteredVarieties.map((variety) => (
            <div
              key={variety.name}
              className="card-variety group flex flex-col h-full cursor-pointer hover:shadow-lg transition-all duration-300"
            >
              {/* Image Container */}
              <div className="relative aspect-[4/3] bg-gradient-to-br from-primary/5 to-accent/5 flex items-center justify-center border-b border-border/8 overflow-hidden">
                <img
                  src={variety.imagePlaceholder}
                  alt={variety.name}
                  className="w-full h-full object-cover z-0 group-hover:scale-105 transition-transform duration-300"
                  onError={(e) => {
                    (e.target as HTMLElement).style.opacity = '0';
                  }}
                />

                {/* Origin tag */}
                <div className="absolute top-3 left-3 z-10">
                  <span
                    className={`badge-origin ${typeLabels[variety.type]?.class || "badge-origin--imported"}`}
                  >
                    <MapPin className="h-3 w-3" />
                    <span>{typeLabels[variety.type]?.label || variety.type}</span>
                  </span>
                </div>
              </div>

              {/* Content */}
              <div className="card-content flex flex-col justify-between flex-grow p-5 bg-white">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-lg text-primary">{variety.name}</h3>
                    <span className="font-body text-xs font-semibold text-foreground-muted">{variety.origin}</span>
                  </div>
                  <p className="font-body text-xs text-foreground-muted line-clamp-3 leading-relaxed">
                    {variety.description}
                  </p>
                </div>

                {/* Specs / Price Footer */}
                <div className="mt-5 pt-4 border-t border-border/8 flex flex-col gap-2 font-body text-xs">
                  <div className="flex justify-between">
                    <span className="text-foreground-muted">Profile:</span>
                    <span className="font-semibold text-primary">{variety.taste}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-foreground-muted">Texture:</span>
                    <span className="font-medium text-primary">{variety.texture}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-foreground-muted">Market:</span>
                    <span className="font-medium text-primary text-right text-[10px]">{variety.marketSource}</span>
                  </div>
                  <div className="flex items-center justify-between mt-1 text-sm bg-accent/6 rounded-lg p-2 text-accent font-semibold">
                    <div className="flex items-center gap-0.5">
                      <DollarSign className="h-3.5 w-3.5" />
                      <span>Price Range:</span>
                    </div>
                    <span>{variety.priceRange}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Container>
    </SectionWrapper>
  );
}
