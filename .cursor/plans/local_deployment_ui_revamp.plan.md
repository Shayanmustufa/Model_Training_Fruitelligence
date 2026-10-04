---
name: Local Deployment UI Revamp
overview: Create a focused UI for the local deployment clone containing only the Problem Statement (Intro), the AI Classifier, and the Team Profile cards.
todos:
  - id: create-problem-statement
    content: Create `ProblemStatement.tsx` (or modify `Hero.tsx`) to highlight the environmental and supply-chain problem statement extracted from the PDF.
    status: done
  - id: extract-team-profiles
    content: Trim `AboutUs.tsx` to only contain the "Meet the Developers" profile cards, removing the mission and old problem grids.
    status: done
  - id: update-main-page
    content: Modify `src/app/page.tsx` to strictly render the Intro, the `AIClassifierDemo`, and the Team Profiles, removing all other components.
    status: done
  - id: cleanup-unused-sections
    content: Delete unused components from `src/components/sections/` (e.g., BentoFeatures, EconomicImpact, Roadmap, etc.) to keep the local repo clean.
    status: done
isProject: false
---

# Local Deployment UI Revamp Plan

## 1. Introduction / Problem Statement Section
We will repurpose the top section of the page to display the exact **Problem Statement** from the provided PDF:
> "A large share of harvested fruit never reaches a consumer — lost to spoilage, inconsistent manual quality checks, over-production against unpredictable demand, or inefficient multi-handler supply chains, taking the water, land, labor, and transport already invested in it. Decomposing organic waste is a significant source of landfill methane, and redundant transport and handling add unnecessary carbon output. Fruitelligence applies computer vision, IoT sensing, and an agentic AI decision layer across classification, inventory, and supply chain stages to keep more fruit in the food system and out of the waste stream."

*Implementation: We will create a new component `ProblemStatement.tsx` or overhaul `Hero.tsx` with a clean, typography-focused design highlighting these points.*

## 2. The Classifier
The `AIClassifierDemo.tsx` will immediately follow the intro. This component is already built and working perfectly, so it will be kept exactly as-is.

## 3. Team Profile Cards
We will modify `AboutUs.tsx` to **remove** the "Our Mission" and "Problem vs Vision Grid" sections. It will be stripped down to only show the **"Meet the Developers"** profile cards (Abdul Qadir Satti, Shayan Mustufa, Arfeen Ahmed Siddiqui).

## 4. Main Page Assembly (`page.tsx`)
We will rewrite `frontend-local/src/app/page.tsx` to import and render only:
1. `Navbar`
2. `ProblemStatement`
3. `AIClassifierDemo`
4. `AboutUs` (which now only contains the team profiles)
5. `Footer`

## 5. Cleanup
All other sections (e.g., `BentoFeatures.tsx`, `EconomicImpact.tsx`, `MarketplaceDemo.tsx`, `Roadmap.tsx`, `TreeDigitization.tsx`, `VarietiesGallery.tsx`, `HealthUses.tsx`) will be deleted from the `frontend-local` folder so the codebase remains lightweight and strictly focused on this specific demo.
