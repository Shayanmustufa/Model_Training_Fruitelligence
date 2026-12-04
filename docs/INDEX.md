# Fruitelligence FYP directory guide

[Final v4 setup and geofencing walkthrough](final-v4-setup.md)

## Active applications

| Folder | Purpose | Repository/runtime |
| --- | --- | --- |
| [frontend](../frontend) | Academic final-year-project application | Parent Git repository; independent Next.js dependencies and environment. |
| [Fruitelligence pitching](../../Fruitelligence%20pitching) | Pitching frontend and its own complete backend | Separate Git repository; authoritative guides remain inside it. |
| [backend](../backend) | FYP FastAPI inference service and active date and fruit models | The FYP frontend connects through server-only `CLASSIFY_API_URL`. |
| [Fruitelligence Date exhibition plan](../../Fruitelligence%20Date%20exhibition%20plan) | Dates-only exhibition website and backend | Separate local project based on the FYP UI. |
| [research](../research) | Model references, experiments, and scientific visualizations | Not part of either frontend build. |
| [archive](../archive/ARCHIVE.md) | Earlier code, launch scripts, UI experiments, and automation | Preserved historical work. |

From the workspace root:

```powershell
.\dev.ps1                       # FYP frontend + backend
.\stop-dev.ps1                  # Stop managed process trees
```

The frontend uses port 3000 and the backend uses port 8000 by default.
Use `-FrontendPort` and `-BackendPort` for alternatives. Existing environment
files are retained. Manual frontend startup remains `npm run dev` inside either
application. See [AGENTS.md](../AGENTS.md) for backend and environment details.

## Document categories

| Folder | What belongs here |
| --- | --- |
| fyp/plans, fyp/reports | Academic implementation phases and progress reports. |
| startup/business, proposals, pitches, events | Commercial strategy, submissions, grant pitches, and event preparation. |
| research/nutrition, market-surveys | Nutrition source material and market research. |
| technical/architecture, features, plans, deployment | Architecture references, implemented features, future technical plans, deployment comparisons. |
| meetings | Meeting minutes and agreed work. |
| tooling | Setup prompts, migration records, and reference-copy metadata. |
| archive | Historical notes, superseded proposals, and inventory snapshots. |

The [FYP phase plan](fyp/plans/mom_1_1_frontend_plan.md) and the pitching app's
[local implementation plan](../../Fruitelligence%20pitching/docs/nic_hyderabad_implementation_plan.md)
remain the respective implementation guides. Their plans are not executed by
this cleanup. The [architecture report](technical/architecture/ARCHITECTURE.md)
is a labelled historical snapshot; current code and agent guidance take precedence.

## Pitching reference copies

Files under `startup/reference` and `technical/reference` are labelled central
copies. Originals stay in the independent pitching repository and are
authoritative. [Source, commit, date, and SHA-256 metadata](tooling/pitching-reference-copies.json)
identifies each copy. [Refresh instructions](tooling/directory-cleanup.md) explain
the explicit update process; copies are not automatically synchronized.

## Catalogue

### Fyp

- [Administrator sign-in entry plan](../frontend/docs/admin-sign-in-entry-plan.md) — make administrator access discoverable from user sign-in while retaining the existing protected login flow.

- [Model workbench setup](../frontend/docs/model-workbench-setup.md) — Neon dataset staging, local connector configuration, limits, and cleanup.
- [Shared Model demo plan](../frontend/docs/model-workbench-shared-demo-plan.md) — reconcile revision visibility and serve one active candidate classifier across devices.
- [Dataset preparation and publishing script](../frontend/docs/model-workbench-pipeline.md) — retrieve originals, review and augment training data, then publish externally retrained candidate weights.
- [Admin model workbench plan](../frontend/docs/admin-model-workbench-plan.md) — three phases for native dataset drafts, local-server transfer, and a separate candidate-model demo.
- [mom_1_1_frontend_plan.md](fyp/plans/mom_1_1_frontend_plan.md) — `fyp/plans`
- [mom_1_1_frontend_progress_report.md](fyp/reports/mom_1_1_frontend_progress_report.md) — `fyp/reports`

### Startup

- [fruitelligence_business_model.md](startup/business/fruitelligence_business_model.md) — `startup/business`
- [NIC_Hyderabad_work.txt](startup/events/NIC_Hyderabad_work.txt) — `startup/events`
- [fruitelligence_grant_pitch.docx](startup/pitches/fruitelligence_grant_pitch.docx) — `startup/pitches`
- [fruitelligence_grant_pitch.md](startup/pitches/fruitelligence_grant_pitch.md) — `startup/pitches`
- [fruitelligence_proposal.docx](startup/proposals/fruitelligence_proposal.docx) — `startup/proposals`
- [fruitelligence_Proposal_for elevate.docx](startup/proposals/fruitelligence_Proposal_for%20elevate.docx) — `startup/proposals`
- [scope.md](startup/reference/business/scope.md) — `startup/reference/business`
- [DESIGN.md](startup/reference/design/DESIGN.md) — `startup/reference/design`
- [nic_hyderabad_implementation_plan.md](startup/reference/events/nic_hyderabad_implementation_plan.md) — `startup/reference/events`

### Research

- [Karachi_Dates_Market_Survey_Report.docx](research/market-surveys/Karachi_Dates_Market_Survey_Report.docx) — `research/market-surveys`
- [models.md](research/models.md) — `research`
- [Fruitelligence_Final_Nutritional_Table.xlsx](research/nutrition/dates/Fruitelligence_Final_Nutritional_Table.xlsx) — `research/nutrition/dates`
- [FYP-Work.docx](research/nutrition/dates/FYP-Work.docx) — `research/nutrition/dates`
- [Meta-Data.csv](research/nutrition/dates/Meta-Data.csv) — `research/nutrition/dates`
- [Apple_Nutritional_Profile_Health_Mapping_Final.md](research/nutrition/fruits/Apple_Nutritional_Profile_Health_Mapping_Final.md) — `research/nutrition/fruits`
- [Banana_Nutritional_Profile_Health_Mapping_Final.md](research/nutrition/fruits/Banana_Nutritional_Profile_Health_Mapping_Final.md) — `research/nutrition/fruits`
- [Guava_Nutritional_Profile_Health_Mapping_Final.md](research/nutrition/fruits/Guava_Nutritional_Profile_Health_Mapping_Final.md) — `research/nutrition/fruits`

### Technical

- [Infrastructure and API map](technical/architecture/infrastructure-map.md) — interactive Archify diagrams and a complete method/path catalogue for both frontends and FastAPI.
- [ARCHITECTURE.md](technical/architecture/ARCHITECTURE.md) — `technical/architecture`
- [DB-Deployment-Options.docx](technical/deployment/DB-Deployment-Options.docx) — `technical/deployment`
- [bounding-box.md](technical/features/bounding-box.md) — `technical/features`
- [date-detector-model.md](technical/features/date-detector-model.md) — `technical/features`
- [detector_tuning.md](technical/features/detector_tuning.md) — `technical/features`
- [live-demo.md](technical/features/live-demo.md) — `technical/features`
- [other-fruits-classification-grading.md](technical/features/other-fruits-classification-grading.md) — `technical/features`
- [translation.md](technical/features/translation.md) — `technical/features`
- [admin_database_integration_plan.md](technical/plans/admin_database_integration_plan.md) — `technical/plans`
- [live_debug_plan.md](technical/plans/live_debug_plan.md) — `technical/plans`
- [user_registration_sequence.md](technical/reference/architecture/user_registration_sequence.md) — `technical/reference/architecture`
- [vercel_deployment.md](technical/reference/deployment/vercel_deployment.md) — `technical/reference/deployment`
- [fruit_quality_integration.md](technical/reference/features/fruit_quality_integration.md) — `technical/reference/features`
- [phase_6_live_detection_plan.md](technical/reference/plans/phase_6_live_detection_plan.md) — `technical/reference/plans`

### Meetings

- [Minutes_of_Meeting_EarthRenewal_AI.md](meetings/Minutes_of_Meeting_EarthRenewal_AI.md) — `meetings`

### Tooling

- [Cleanup validation](tooling/cleanup-validation.md) — builds, preservation checks, and shared-backend smoke results.
- [directory-cleanup.md](tooling/directory-cleanup.md) — `tooling`
- [directory-migration.json](tooling/directory-migration.json) — `tooling`
- [pitching-reference-copies.json](tooling/pitching-reference-copies.json) — `tooling`
- [01-SETUP.md](tooling/prompts/01-SETUP.md) — `tooling/prompts`
- [02-FRONTEND.md](tooling/prompts/02-FRONTEND.md) — `tooling/prompts`
- [03-BACKEND.md](tooling/prompts/03-BACKEND.md) — `tooling/prompts`
- [worker-agents-walkthrough.md](tooling/worker-agents-walkthrough.md) — `tooling`

### Archive

- [ARCHIVE.md](archive/ARCHIVE.md) — `archive`
- [ignored-files-full.txt](archive/inventories/ignored-files-full.txt) — `archive/inventories`
- [ignored-paths-summary.txt](archive/inventories/ignored-paths-summary.txt) — `archive/inventories`
- [changestomake.txt](archive/notes/changestomake.txt) — `archive/notes`
- [todays_work_summary.txt](archive/notes/todays_work_summary.txt) — `archive/notes`
- [implementation_plan.md](archive/plans/implementation_plan.md) — `archive/plans`

For research outputs and regeneration inputs, see [visualization usage](../research/visualizations/USAGE.md). Hidden configuration and ignored runtime folders remain in place.
