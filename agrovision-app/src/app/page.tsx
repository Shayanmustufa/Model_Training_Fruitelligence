import Navbar from "@/components/layout/Navbar";
import Hero from "@/components/sections/Hero";
import BentoFeatures from "@/components/sections/BentoFeatures";
import VarietiesGallery from "@/components/sections/VarietiesGallery";
import EconomicImpact from "@/components/sections/EconomicImpact";
import HealthUses from "@/components/sections/HealthUses";
import AboutUs from "@/components/sections/AboutUs";
import AIClassifierDemo from "@/components/sections/AIClassifierDemo";
import MarketplaceDemo from "@/components/sections/MarketplaceDemo";
import TreeDigitization from "@/components/sections/TreeDigitization";
import Roadmap from "@/components/sections/Roadmap";
import Footer from "@/components/layout/Footer";

export default function Home() {
  return (
    <>
      {/* Navigation Header */}
      <Navbar />

      {/* Main Page Layout */}
      <main className="flex-grow">
        {/* Hero Banner Area */}
        <Hero />

        {/* Demos Section */}
        <div id="demos-container" className="scroll-mt-12 bg-background-alt/10 border-t border-b border-border/8">
          {/* AI Classifier Scanner Demo */}
          <AIClassifierDemo />
          {/* Farm-to-Buyer Marketplace Comparison Demo (Temporarily Hidden) */}
          {/* <MarketplaceDemo /> */}
        </div>

        {/* Core Pillars Bento Grid */}
        <BentoFeatures />

        {/* Global/Local Variety Database */}
        <VarietiesGallery />

        {/* Regional GDP Statistics (Dark section) */}
        <EconomicImpact />

        {/* Health, Nutritional & Industrial Benefits */}
        <HealthUses />

        {/* Orchard GIS Traceability Demonstration */}
        <TreeDigitization />

        {/* Project Creators & Team Bios */}
        <AboutUs />

        {/* Project Timeline Milestones */}
        <Roadmap />
      </main>

      {/* Footer Branding Area */}
      <Footer />
    </>
  );
}
