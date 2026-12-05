import Navbar from "@/components/layout/Navbar";
import HeroSection from "@/components/sections/HeroSection";
import ProblemStatement from "@/components/sections/ProblemStatement";
import StakeholderBenefits from "@/components/sections/StakeholderBenefits";
import ClassifierStage from "@/components/stage/ClassifierStage";
import FutureScope from "@/components/sections/FutureScope";
import ImpactSection from "@/components/sections/ImpactSection";
import AboutUs from "@/components/sections/AboutUs";
import Footer from "@/components/layout/Footer";
import LiveDemoLayout from "@/components/layout/LiveDemoLayout";
import LiveDemoPanel from "@/components/sections/LiveDemoPanel";

export default function Home() {
  return (
    <LiveDemoLayout rightPanel={<LiveDemoPanel />}>
      <Navbar />
      <main id="main-content" className="flex-grow">
        <HeroSection />
        <ProblemStatement />
        <StakeholderBenefits previewAvailable={(process.env.NODE_ENV === "development" && process.env.OPERATIONS_PREVIEW === "1") || (process.env.NODE_ENV === "production" && process.env.GEOFENCING_PUBLIC_PREVIEW === "1")} />
        <ClassifierStage />
        <FutureScope />
        <ImpactSection />
        <AboutUs />
      </main>
      <Footer />
    </LiveDemoLayout>
  );
}
