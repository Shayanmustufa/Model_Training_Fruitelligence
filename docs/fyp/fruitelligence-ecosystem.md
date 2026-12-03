# Fruitelligence ecosystem and feature guide

**Final documentation snapshot · 3 December 2026**

Fruitelligence helps people identify fruit and make better-informed choices about what to eat or buy. It also presents a way for growers to track harvests, manage stock, and sell directly through their own online and physical stores. The academic FYP already provides image classification, nutrition and questionnaire-based guidance, a browser live date demo, and administrative tools. The NIC showcase illustrates the grower experience with sample data. Direct commerce and connected orchard operations are the proposed next layer.

## The problem and who it affects

| Audience | Problem | What Fruitelligence provides or proposes |
| --- | --- | --- |
| Consumers and households | Fruit and date varieties can be hard to distinguish. Identity, nutrition, visible quality, and origin are often presented separately. | Identify supported produce from an image, review relevant information, and eventually find a grower with available stock. |
| Farmers, orchard owners, and cooperatives | Harvest, grading, storage, dispatch, and in-store sales can be tracked in separate records. Stock visibility and direct customer reach suffer when those records are disconnected. | A proposed batch workflow with inventory, alerts, a farmer assistant, storefronts, and point of sale (POS). |
| Buyers, distributors, and retailers | Sourcing requires current quantities, origin, handling details, and a way to contact the supplier. | Proposed grower-approved availability and batch summaries, with inquiries or orders once supply and fulfillment are reliable. |
| Project administrators and model operators | The team needs to manage consented activity, investigate usage, and test candidate models. | A protected admin portal and model workbench, with optional staging and model receiver services. |

## What happens on /ecosystem

The [ecosystem page](http://localhost:3000/ecosystem) is a public product explanation. It renders localized content and diagrams from the application's translation messages and component definitions. It has no data-entry form or marketplace API. Its actions navigate to sections of the page and to the two experiences a visitor can try today.

| Page section | What it explains | What the visitor can do |
| --- | --- | --- |
| Introduction and platform diagram | Consumers bring interest and demand. Growers bring availability, produce information, and selling opportunities. Fruitelligence connects both through guidance, quality information, discovery, and grower tools. | Use **For consumers** or **For growers** to jump to the relevant section. The header includes Home, language, and theme controls. |
| Consumer journey | Identify fruit → review nutrition, guidance, and quality → discover a grower → buy online or visit a physical store. | The identification and review steps are available through the homepage classifier. Discovery and purchasing describe the intended finished product. |
| Grower journey | Harvest → assess and record → store and track → publish availability → sell online or through POS → update stock and sales records. | Read how harvest records, the supply chain, inventory, alerts, assistance, POS, and storefronts would connect. The showcase demonstrates selected steps. |
| Direct connection | Consumers could see origin and meet the producer. Growers could control presentation and pricing and build repeat demand. | Review the intended benefits. Better prices and higher grower income depend on real sales, operating costs, and fulfillment. |
| Repeat visits | Guidance attracts consumers, discovery connects them to growers, grower tools keep availability current, and a good buying experience gives consumers a reason to return. | See how the consumer and grower experiences would reinforce each other. |
| Business model and extensions | Grower and group subscriptions, optional Consumer Plus, future transaction services, and optional hardware and location integrations. | Read the commercial proposal and follow the final links to [fruit identification](http://localhost:3000/#classifier) or the [grower showcase](http://localhost:3000/showcase#dashboard). |

The page copy, section ordering, anchor links, and controls are defined in the [ecosystem component](../../frontend/src/components/ecosystem/Ecosystem.tsx) and [English messages](../../frontend/messages/en.json). Public UI supports English, Urdu, and Arabic, with right-to-left layouts for Urdu and Arabic and a light/dark theme.

### Integrated grower operations

When enabled, **Grower workspace** opens the existing sign-in and site-assignment flow. The workspace has Overview, Farms, Stock, Processing, and Shipments. Farms links plantings and their crop cycles to orchard blocks. Approval makes a cycle active and allows multiple recorded harvests before explicit completion. Stock, processing, quality, clearance, and trace use the same batch records. The protected workspace continues to use the app's account and database services.

On the loopback development server, **Try the local operations demo** opens the synthetic Ajwa scenario. The public showcase continues to use its original sample data. Store discovery, online orders, and POS remain future capabilities.

## Working consumer features

| Feature | What fills it and how it works | Result |
| --- | --- | --- |
| Home | The hero, problem statement, stakeholder benefits, classifier, future scope, impact, about, and footer combine localized product content with working controls and links to the ecosystem and showcase. | A visitor can understand the project and reach the classifier without creating an account. |
| Date identification | The visitor uploads a photo or captures one with the camera. Next.js forwards the image to FastAPI. A MobileNetV4 gate checks whether it looks like a date, then MobileViT-S predicts the variety. | A supported result can show variety, confidence, alternatives, and related content. The eight supported varieties are Ajwa, Amber, Kalmi, Mabroom, Mazafati, Rabbi, Sagai, and Zahedi. Unrecognized input and service failures have separate outcomes. |
| Fruit identity and quality | The visitor selects the fruit mode and supplies a photo. FastAPI uses a fruit gate and an EfficientNetV2-B0 ONNX model, with separate public API routing from the date flow. | Apple, banana, or guava with a predicted A grade, B grade, or Rotten label. The UI suppresses nutrition and health suggestions for Rotten results. Image quality predictions are indicative. A commercial grade or food-safety determination requires independent checks. |
| Nutrition and personalized guidance | Reference nutrition data fills the result view. The visitor's questionnaire answers feed recommendation rules. The profile can be used in the current session or saved with consent when database services are configured. | The app can show nutrition context and profile-based suggestions for supported results. These suggestions are informational. |
| Live Demo | In a supported desktop layout, the visitor completes the profile step and permits camera access. Browser-side ONNX detection locates a date. The live controller captures stable targets, sends frames to the date classifier, and clears stale results as the target changes. | Continuous date identification beside the public page. Explicit upload and camera capture remain available through the manual experience. |
| Public account and progress | Registration accepts a username, password, and explicit storage agreement. Sign-in uses username/password. The account page reads only the signed-in user's eligible saved profile and activity. | Saved questionnaire, scan totals, accepted/unrecognized counts, recent activity, password changes, consent controls, and deletion. Guest and account histories remain separate. |
| Newsletter and privacy | A visitor submits an email for the newsletter. Neon stores the subscription when configured, and an optional Google Sheets webhook can receive a notification. The privacy page describes storage and controls. | A separate subscriber record. Signing up for the newsletter does not create a Fruitelligence account. |

The Next.js app is the public and administrative entry point. FastAPI loads the local inference models. Neon, Better Auth, and the frontend APIs handle configured account and data workflows. The manual date proxy can save result metadata for eligible consented uploads and explicit captures, deduplicated by request ID. Automatic live inference and the current fruit proxy do not write these scan-history records. The scan database does not store uploaded images or filenames. Inactive visitor data is eligible for deletion after 180 days through the configured retention job. [Public access](../../frontend/docs/public-access.md) · [Collection and retention](../../frontend/docs/phase-9-collection.md) · [Date Live Demo](../technical/features/live-demo.md) · [Fruit model](../technical/features/other-fruits-classification-grading.md) · [Current fruit proxy](../../frontend/src/app/api/classify/fruits/route.ts)

## Grower showcase and where its data comes from

The [showcase](http://localhost:3000/showcase) is an interactive NIC demonstration. Its tabs use URL fragments, so visitors can link directly to the dashboard, assistant, or notifications. All three read from seeded fixtures and translated content.

| Showcase feature | What the visitor does | What fills the screen |
| --- | --- | --- |
| [Orchard Dashboard](http://localhost:3000/showcase#dashboard) | Filter by fruit and grade, search, clear filters, and open batch details from a row or an alert. | Nine seeded batches covering apple, banana, and guava across Grades A, B, and C. Their 900 kg of illustrative stock drives summaries and distributions. Batch ID, orchard, harvest date, stage, quantity, and handling text fill the detail and journey views. |
| [Farmer Assistant](http://localhost:3000/showcase#assistant) | Pick a sample question or enter a prompt, replay a scenario, reset, or try simulated voice. | Scripted replies cover quality, storage, stock, and handling using named sample batches. The voice control runs a scripted interaction. |
| [Notifications](http://localhost:3000/showcase#notifications) | Play, pause, reset, or dismiss timed sample alerts. | A timer cycles handling, stock, and readiness scenarios tied to sample batches. |

The showcase grades are illustrative labels. The live fruit model has its own **Rotten** output. Changing a showcase filter or playing an alert does not create or change orchard records. [Showcase component](../../frontend/src/components/showcase/Showcase.tsx) · [Sample data and scenarios](../../frontend/src/lib/showcaseData.ts)

## How the grower and commerce features would be populated

The table describes the data ownership and behavior implied by the finished-product vision. It is a workflow specification at product level. The live data contracts, commercial grading rubric, and fulfillment policies are still to be defined.

| Feature | Who or what supplies the data | How the feature would work |
| --- | --- | --- |
| Farm and store onboarding | A grower or cooperative representative enters farm, team, contact, public store, hours, and pickup or delivery information. | Users receive farm-scoped roles. Growers choose which origin and store details to publish. Group operators can view authorized farms. |
| Harvest intake | A farm worker records batch ID, produce type and variety when known, orchard or plot, harvest date, quantity, unit, and initial location. | The batch becomes the record used by inspection, storage, inventory, and sales. Staff can correct mistakes with traceable adjustments. |
| Quality assessment | Staff add assessment photos or manual observations. The classifier can supply a suggested result where the crop is supported. A reviewer records the accepted grade, assessor, and time. | Model output assists triage. The approved result and handling decision determine whether the batch is stored, reviewed, released, or withheld. |
| Supply chain and stock | Workers record movements and quantities at grading, storage, allocation, dispatch, receipt, and sale. | Batch history shows where produce is and what happened to it. An inventory ledger derives available, reserved, and sold quantities. Internal details remain scoped to permitted users. |
| Dashboard and alerts | Real batch records and stock movements fill counts and trends. Staff configure rules and owners for low stock, handling deadlines, and readiness. | Alerts point to an actionable batch, can be acknowledged, and have a traceable resolution. A grower sees a change in the dashboard as stock moves. |
| Farmer Assistant | A grower enters a supported question via text or, when implemented, voice. The service reads authorized stock, batch, and handling references. | Replies cite the relevant records, distinguish missing data, and help the grower decide what to review. Staff control inventory and sales changes. |
| Store discovery and listings | Growers publish approved batches with available quantity, unit price, public origin, and store or collection options. | Consumers browse availability and choose to visit a physical outlet or start an online order. Listings reflect real stock and growers can unpublish them. |
| Online orders and fulfillment | Consumers choose quantities and supply necessary contact and fulfillment details. Store staff and payment or delivery providers update order state. | An order reserves inventory, confirmed fulfillment records the sale, and cancellation releases the reservation. The flow needs refunds, failed-payment handling, and a dispute process. |
| In-store POS | Staff select produce or batch, record quantity, price, payment, and available receipt details. | In-store sales and online orders use the same inventory. Returns and adjustments update that shared record so listed availability stays accurate. |
| Buyer and distributor tools | Growers publish permitted batch summaries. Buyers provide sourcing needs and contact or fulfillment information. | Buyers can find batches by crop, quantity, readiness, and origin, then make an inquiry or place an order where the workflow supports it. |

A complete grower journey would let a worker record a harvest, approve a grade, move the batch into stock, and publish part of that stock. A customer could discover the grower and buy online or in-store. The sale would update the same available quantity seen by staff and future customers. The consumer's private questionnaire is outside the grower's operational and sales records.

## Administration and model improvement

| Feature | What fills it | Purpose and controls |
| --- | --- | --- |
| Protected admin portal | Configured administrator membership and sign-in, plus the project's Neon records. | Provisioned administrators sign in separately with their verified email and pattern. Overview, visitors, health profiles, subscribers, scans, audit, and settings provide controlled access to records. Filters, CSV exports, and confirmed deletion support operations. Sensitive actions are audited. |
| Dataset draft | An administrator creates labels and selects source images in the workbench. The draft can be saved locally and imported or exported. | Lets the team organize a candidate dataset with labels under its control. |
| Dataset transfer and preparation | The optional connector pulls a staged submission. Staff review flagged originals and supply explicit decisions. | Originals are preserved. The pipeline prepares grouped training and validation splits and applies augmentation to training data only. |
| Candidate model demo | External training produces EfficientNetV2-S Safetensors weights. The pipeline packages weights and metadata and publishes through the configured candidate receiver. | Authorized staff can test candidate predictions separately. Activation in the workbench does not replace the public date or fruit models. |

The database, dataset connector, and candidate-model receiver each need their own configuration. The training itself runs outside the app. [Admin portal](../../frontend/docs/phase-10-admin-portal.md) · [Workbench operations](../../frontend/docs/model-workbench-setup.md) · [Dataset pipeline](../../frontend/docs/model-workbench-pipeline.md)

## Business model, extensions, and evidence

- **Grower subscriptions** would fund operational software for farms and cooperatives, including inventory, storefront management, POS, and assistance. A group plan would add multi-farm oversight.
- **Optional Consumer Plus** would add family profiles, reminders, household inventory, and richer planning. Basic identification and guidance are intended to remain available for free. Existing account history is a working feature and does not imply an active paid plan.
- **Transaction services** could support disclosed fees after ordering, fulfillment, payments, refunds, and disputes are operational. The commercial plan uses Sindh as a proposed pilot area. Its pricing and demand assumptions are hypotheses. [Business model and pilot gates](../startup/business/fruitelligence_business_model.md)
- **Connected weighing** could write calibrated weight readings into batch records. **IoT monitoring** could supply timestamped storage-condition readings for alerts. **Location-based tracking** could add consented arrival and departure events. These are optional extensions to the manual workflow.
- **Field validation** should track performance by supported crop and label, including unrecognized inputs, and compare assessment results with human-reviewed grades. An operations pilot could measure batch completeness, stock discrepancies, time spent reconciling records, handling losses, fulfilled orders, and repeat purchases against a baseline. The showcase figures are sample data, and the project documentation does not establish real loss reduction, income gains, or marketplace activity.

## Verification for this snapshot

The local homepage, ecosystem, showcase, privacy, sign-in, registration, and administrator sign-in pages returned HTTP 200. The local API health check reported both classifiers loaded. This review used current components, routes, fixtures, and project documentation. It did not execute database-backed account and admin workflows, make camera or model-accuracy measurements, or verify a hosted deployment. The academic FYP is the subject of this guide. The pitching and date exhibition projects are separate applications listed in the [repository directory guide](../INDEX.md).
