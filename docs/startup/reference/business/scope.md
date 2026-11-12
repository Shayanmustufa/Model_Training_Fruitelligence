> **Reference copy, 2026-11-08.** The [original in the independent pitching repository](../../../../frontend-local/docs/scope.md) is authoritative. Links are rebased for this catalogue; refresh explicitly when the original changes.

# Fruitelligence: Project Scope

Final Year Project, FAST School of Computing, Karachi Campus.

**Team**
- Syed Shayan Mustafa Rizvi: Group Leader, ML & Backend
- Arfeen Ahmed Siddiqui: Frontend & System Architect
- Abdul Qadir Satti: Data Researcher & Project Strategist

---

## 1. Summary

Fruitelligence is a working fruit-identification prototype with a wider vision for reducing avoidable fruit loss. The current application identifies eight date varieties and three fruit categories (apple, banana, and guava), displays date nutrition information, and provides questionnaire-based guidance. The separate product showcase demonstrates orchard inventory, scripted farmer assistance, supply-chain stages, and notifications with shared sample data. Quality-model integration remains pending; the demonstrations are not measured product outcomes.

## 2. The Problem

A large share of harvested fruit never reaches a consumer. Causes:
- Spoilage
- Inconsistent manual quality checks
- Over-production against unpredictable demand
- Inefficient multi-handler supply chains

Consequences:
- Wasted water, land, labor, and transport already invested in the fruit
- Landfill methane from decomposing organic waste
- Extra carbon output from redundant transport and handling

## 3. Intended Contribution

| Area | Description |
|---|---|
| Informed consumer choices | Existing fruit/date identification, date nutrition information, and questionnaire-based guidance illustrate the first working part of the product. |
| Quality assessment | Planned A/B/C grading initially targets apple, banana, and guava. Quality model integration is pending; current identification confidence is not a quality grade. |
| Orchard stock visibility | An interactive orchard-owner dashboard demonstrates sample inventory, batch-grade summaries, handling alerts, filters, and batch details. |
| Farmer assistance | A farmer assistant demonstrates scripted text and simulated voice conversations about quality, handling, and stock, without recording audio or calling a chatbot service. |
| Supply-chain transparency | Sample batch availability, project grades, and supply-chain journeys illustrate how growers and buyers could coordinate. No trading or logistics service is currently offered. |
| Reduced avoidable loss | These planned tools aim to support better handling and timely movement of usable fruit; no quantity of fruit saved or emissions avoided has been measured. |

## 4. SDG Alignment

| Goal | Focus | Contribution |
|---|---|---|
| SDG 12.3 | Responsible Consumption and Production | The product vision aims to support reduction of avoidable losses and waste; it does not establish progress against the UN indicator. |
| SDG 2 | Zero Hunger | Keeping more usable fruit in circulation is an intended contribution to food availability. |
| SDG 3 | Good Health and Well-Being | Existing identification and questionnaire-based guidance support informed food choices. |
| SDG 9 | Industry, Innovation and Infrastructure | Computer vision and planned stock-information tools illustrate potential agricultural digital infrastructure. |
| SDG 13 | Climate Action | Avoiding unnecessary loss could reduce wasted resources and associated emissions; no climate benefit has been measured. |

SDG alignment describes intended contributions, not UN or FAO endorsement.

## 5. Prototype Being Showcased

- A **CNN-based image classifier** that takes one uploaded photo and returns:
  - Predicted fruit variety
  - Confidence score
  - Per-class probability breakdown
- A **health recommender system** that turns the identified variety into profile-specific dietary guidance for the user.
- These working features demonstrate **identification and guidance**. Freshness, food safety, commercial grading, and quality certification cannot be inferred from the existing identity confidence score.

## 6. Stakeholders and Product Vision

Consumers can use the existing classifier. Orchard owners are the only audience receiving a dashboard demonstration. Farmers receive a scripted assistant demonstration. Both are available on `/showcase`, alongside a timed notification demonstration. Buyers, distributors, and retailers are shown the intended benefits of clearer batch-quality and availability information, without a separate dashboard or live marketplace.

## 7. Future Scope: Freshness & Rotting Classification

The initial quality-grading target is apple, banana, and guava. Integration of trained quality models is pending. Existing illustrations of ripeness and spoilage stages are concept images, not predictions:

**Fresh, Ripening, Near-spoilage, Rotten**

The showcase dashboard labels its illustrative A/B/C grades and handling suggestions separately from actual model outputs. A dedicated quality-results interface remains later work. Dates retain working variety identification; dates-only camera detection is a separate later phase.

## 8. Platform Capabilities (Reference)

- Working: fruit/date identification, date nutrition information, questionnaire-based guidance, light/dark modes, and English/Urdu/Arabic localization.
- Interactive demonstrations: orchard inventory and supply-chain views, scripted farmer chat/simulated voice, and timed notifications using nine shared sample batches totaling 900 kg.
- Later demonstration: a dedicated quality-assessment results interface, separate from live identity inference.
- Later working integration: dates-only camera detection and deployment readiness.
- Excluded from the NIC showcase: geofencing, IoT, weighing, admin/database work, and exhibition/QR/LinkedIn deliverables.

## 9. Evidence Used on the Landing Page

- FAO reports global post-harvest, pre-retail losses of **25.4% for fruits and vegetables combined in 2023**: https://www.fao.org/sustainable-development-goals-data-portal/data/indicators/1231-global-food-losses/en
- UNEP's Food Waste Index Report 2024 estimates **19% of all food available to consumers was wasted in 2022** across retail, food service, and households. Households accounted for **60% of that consumer-stage waste**: https://www.unep.org/resources/publication/food-waste-index-report-2024

These statistics describe different scopes and denominators. They are global context, not fruit-only consumer statistics, Pakistan estimates, or Fruitelligence performance measurements. The page must label sources and data years and must not add the percentages together.
