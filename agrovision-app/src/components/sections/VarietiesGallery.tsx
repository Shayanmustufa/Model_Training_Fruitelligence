"use client";

import React, { useState } from "react";
import { Filter, MapPin, Sparkles, DollarSign } from "lucide-react";
import SectionWrapper from "../layout/SectionWrapper";
import Container from "../layout/Container";

interface DateVariety {
  name: string;
  type: "local" | "imported";
  origin: string;
  description: string;
  taste: string;
  texture: string;
  moisture: string;
  price: string;
  imagePlaceholder: string;
}

export default function VarietiesGallery() {
  const [filter, setFilter] = useState<"all" | "local" | "imported">("all");

  const varieties: DateVariety[] = [
    // Local Varieties
    {
      name: "Aseel",
      type: "local",
      origin: "Sindh (Khairpur)",
      description: "The primary commercial variety of Pakistan. High sugar content, excellent durability, and widely exported.",
      taste: "Rich caramel sweetness",
      texture: "Semi-dry & chewy",
      moisture: "15% - 18%",
      price: "PKR 350 - 500 / kg",
      imagePlaceholder: "/placeholder-aseel.jpg",
    },
    {
      name: "Begum Jangi",
      type: "local",
      origin: "Balochistan (Panjgur)",
      description: "Highly valued variety from the Panjgur oasis. Large size, thin skin, and delightful sweetness.",
      taste: "Mildly sweet with honey notes",
      texture: "Soft & melting",
      moisture: "18% - 22%",
      price: "PKR 450 - 650 / kg",
      imagePlaceholder: "/placeholder-begum-jangi.jpg",
    },
    {
      name: "Dhakki",
      type: "local",
      origin: "D.I. Khan (KPK)",
      description: "A premium, large-sized domestic variety. Known for its fleshy pulp, rich color, and delicate harvest process.",
      taste: "Deep butterscotch sweetness",
      texture: "Very soft & fleshy",
      moisture: "22% - 25%",
      price: "PKR 600 - 800 / kg",
      imagePlaceholder: "/placeholder-dhakki.jpg",
    },
    {
      name: "Rabbi",
      type: "local",
      origin: "Balochistan",
      description: "An elongated dry date variety with dark brown/black color. High nutritional density, great shelf-life.",
      taste: "Subtle natural sweetness",
      texture: "Semi-dry to dry",
      moisture: "12% - 14%",
      price: "PKR 300 - 450 / kg",
      imagePlaceholder: "/placeholder-rabbi.jpg",
    },
    // Imported Varieties
    {
      name: "Ajwa",
      type: "imported",
      origin: "Saudi Arabia (Madinah)",
      description: "A dark, round, small fruit of immense historical and religious value. Extremely rich in essential minerals.",
      taste: "Rich, prune-like, less sugary",
      texture: "Fine, soft, chewy",
      moisture: "14% - 16%",
      price: "PKR 2,500 - 4,000 / kg",
      imagePlaceholder: "/placeholder-ajwa.jpg",
    },
    {
      name: "Medjool",
      type: "imported",
      origin: "Morocco / Jordan",
      description: "Known globally as the 'King of Dates'. Famous for its giant size, Amber skin, and rich moisture content.",
      taste: "Deep maple & caramel",
      texture: "Soft, fibrous, juicy",
      moisture: "20% - 24%",
      price: "PKR 2,000 - 3,500 / kg",
      imagePlaceholder: "/placeholder-medjool.jpg",
    },
    {
      name: "Mabroom",
      type: "imported",
      origin: "Saudi Arabia",
      description: "Elongated dates with a dark bronze color and smooth skin. Rich in fiber, provides slow energy release.",
      taste: "Mildly sweet with subtle toffee notes",
      texture: "Firm & chewy",
      moisture: "15% - 17%",
      price: "PKR 1,800 - 2,800 / kg",
      imagePlaceholder: "/placeholder-mabroom.jpg",
    },
    {
      name: "Irani Mazafati",
      type: "imported",
      origin: "Iran (Bam)",
      description: "Also known as the 'Bam Date'. Soft, dark brown to black, packed with moisture and fresh pulp.",
      taste: "Highly sweet, fresh nectar style",
      texture: "Extremely soft & moist",
      moisture: "26% - 30%",
      price: "PKR 1,200 - 1,800 / kg",
      imagePlaceholder: "/placeholder-mazafati.jpg",
    },
  ];

  const filteredVarieties = varieties.filter(
    (item) => filter === "all" || item.type === filter
  );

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
              Explore regional Pakistani specialties alongside legendary imported dates. Click categories below to filter by origin.
            </p>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 bg-background-alt/80 p-1.5 rounded-xl border border-border/10 self-start">
            <button
              onClick={() => setFilter("all")}
              className={`font-body text-xs md:text-sm font-semibold px-4 py-2 rounded-lg transition-all duration-200 cursor-pointer ${
                filter === "all"
                  ? "bg-primary text-white shadow-sm"
                  : "text-primary hover:bg-primary/5"
              }`}
            >
              All Varieties
            </button>
            <button
              onClick={() => setFilter("local")}
              className={`font-body text-xs md:text-sm font-semibold px-4 py-2 rounded-lg transition-all duration-200 cursor-pointer ${
                filter === "local"
                  ? "bg-primary text-white shadow-sm"
                  : "text-primary hover:bg-primary/5"
              }`}
            >
              Pakistani
            </button>
            <button
              onClick={() => setFilter("imported")}
              className={`font-body text-xs md:text-sm font-semibold px-4 py-2 rounded-lg transition-all duration-200 cursor-pointer ${
                filter === "imported"
                  ? "bg-primary text-white shadow-sm"
                  : "text-primary hover:bg-primary/5"
              }`}
            >
              Imported
            </button>
          </div>
        </div>

        {/* Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {filteredVarieties.map((variety) => (
            <div
              key={variety.name}
              className="card-variety group flex flex-col h-full cursor-pointer hover:shadow-lg transition-all duration-300"
            >
              {/* Image Container with user instructions */}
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
                    className={`badge-origin ${
                      variety.type === "local"
                        ? "badge-origin--local"
                        : "badge-origin--imported"
                    }`}
                  >
                    <MapPin className="h-3 w-3" />
                    <span>{variety.type === "local" ? "Orchard Local" : "Imported"}</span>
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
                    <span className="text-foreground-muted">Moisture:</span>
                    <span className="font-medium text-primary">{variety.moisture}</span>
                  </div>
                  <div className="flex items-center justify-between mt-1 text-sm bg-accent/6 rounded-lg p-2 text-accent font-semibold">
                    <div className="flex items-center gap-0.5">
                      <DollarSign className="h-3.5 w-3.5" />
                      <span>Benchmark Price:</span>
                    </div>
                    <span>{variety.price}</span>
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
