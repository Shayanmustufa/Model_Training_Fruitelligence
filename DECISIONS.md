# Project decisions

## Share one consent-aware profile across date and fruit guidance

**Date:** 2026-12-06
**Status:** Accepted
**Files:** frontend/src/lib/healthRecommendations.ts, frontend/src/components/stage/ClassifierStage.tsx, frontend/src/components/sections/AIClassifierDemo.tsx, frontend/src/components/sections/FruitClassifierDemo.tsx, frontend/src/components/sections/HealthProfileModal.tsx, frontend/messages/

In the context of adding the missing fruit recommendation flow,
facing a separate fruit UI while date and fruit modes use the same five-question health profile,
we decided to share the profile in memory across modes, reuse the existing questionnaire and pitching fruit rules, and present fruit-specific educational guidance only for non-rotten results,
to avoid duplicate profile storage and preserve the existing consent boundary,
accepting that the rules are project decision support rather than clinically validated medical advice.

## Expose the existing fruit and quality classifier beside dates

**Date:** 2026-12-06
**Status:** Accepted
**Files:** frontend/src/components/stage/ClassifierStage.tsx, frontend/src/components/sections/FruitClassifierDemo.tsx, frontend/src/app/api/classify/fruits/route.ts, frontend/messages/

In the context of the FYP homepage showing only date classification despite an available fruit model,
facing an unmounted fruit UI and a fruit proxy that diverged from the bounded pitching backend-for-frontend contract,
we decided to keep the FYP inference backend as source of truth, expose a localized Dates/Fruits switch, and route fruit uploads through the bounded server proxy without persisting scans until the fruit UI has an explicit storage-consent choice,
to make Apple, Banana, and Guava identity and quality results usable without disturbing the date-only live detector,
accepting that fruit quality is a model prediction and not a food-safety assessment.

## Consolidate grower showcase into Traceability & Supplies

**Date:** 2026-12-05
**Status:** Accepted
**Files:** frontend/src/components/operations/, frontend/src/lib/operations/supply-view.ts, frontend/src/app/showcase/page.tsx, frontend/messages/, PRODUCT.md

In the context of moving the orchard dashboard and farmer assistant into role-based operations,
facing incompatible preview crop state and authenticated site workflow records plus duplicated showcase fixtures,
we decided for shared read-only supply projections with separate preview and live adapters, supervisor-only dashboard and farmer-only scripted assistant views, and a compatibility redirect for old showcase links,
to keep site records authoritative and public sample data isolated,
accepting that preview-only grades and simulated voice interactions disappear where no truthful live equivalent exists.

## Support live camera detection on mobile web

**Date:** 2026-12-05
**Status:** Accepted
**Files:** frontend/src/components/layout/LiveDemoLayout.tsx, frontend/src/components/sections/AIClassifierDemo.tsx, frontend/src/components/sections/LiveDemoPanel.tsx, frontend/src/components/sections/CameraFeed.tsx, frontend/messages/

In the context of making the existing live date demo available on phones,
facing a desktop-only entry and a side panel that automatically closed below 1024px,
we decided for a mobile bottom camera panel with a visible entry, 44px exit control, focus handoff, and reserved scroll space while retaining the desktop side panel,
to make camera access and exit usable by touch and keyboard without changing classification or profile rules,
accepting that the camera occupies part of the phone viewport during live mode.

## Use optimized audience photos with a conceptual ecosystem illustration

**Date:** 2026-12-05
**Status:** Superseded in part by photo-backed cards below; ecosystem illustration remains accepted
**Files:** frontend/src/components/sections/StakeholderBenefits.tsx, frontend/src/components/ecosystem/Ecosystem.tsx, frontend/public/assets/audiences/, frontend/messages/

In the context of adding the user's five supplied photos to the audience story,
facing multi-megabyte WebP originals, repeated imagery in an intro collage, and a flow illustration that could imply live tracking,
we decided for responsive WebP derivatives, a decorative four-photo collage, four audience-specific image rows, and a captioned conceptual figure on the Ecosystem grower workflow,
to preserve desktop impact and usable mobile reading without transferring the originals,
accepting additional below-the-fold image requests while relying on lazy loading and browser caching.

## Put audience photos behind their own content cards

**Date:** 2026-12-05
**Status:** Accepted
**Files:** frontend/src/components/sections/StakeholderBenefits.tsx

In the context of the user's correction to the audience imagery,
facing a collage and separate image columns that did not match the requested composition,
we decided for four photo-backed audience cards with a consistent dark readability overlay and no intro collage,
to keep each role's description and action directly associated with its image,
accepting less unobstructed photography in exchange for legible text in both themes.

## Make evaluation journeys explicit without server-side behavioral collection

**Date:** 2026-12-05
**Status:** Superseded by homepage platform access section below
**Files:** frontend/src/app/journeys/, frontend/src/components/journeys/, frontend/src/components/layout/, frontend/messages/

In the context of making public and protected page access easier to evaluate,
facing separate demo/live workflows and an existing consent model limited to health history and marketing,
we decided for a localized journey guide plus explicit opt-in, tab-local event recording with download and clear controls,
to make route progress inspectable without sending behavioral data to the server,
accepting that team-wide aggregate analytics will need a separate consent and retention design before deployment.

## Show platform destinations on the homepage

**Date:** 2026-12-05
**Status:** Superseded by integrated audience section below
**Files:** frontend/src/components/sections/PlatformAccess.tsx, frontend/src/app/page.tsx, frontend/messages/

In the context of simplifying evaluation access,
facing a separate journey page that added navigation and tracking complexity,
we decided for one localized homepage section describing the ecosystem, demo geofencing, and protected admin access,
to make destinations discoverable in the main scroll while preserving authentication and preview flags,
accepting that the site does not collect journey analytics.

## Integrate audience needs and access points in one homepage section

**Date:** 2026-12-05
**Status:** Accepted
**Files:** frontend/src/components/sections/StakeholderBenefits.tsx, frontend/src/app/page.tsx, frontend/messages/

In the context of simplifying the homepage after the platform-access addition,
facing two sections that repeated audience and destination information,
we decided for one editorial audience section with contextual links to the ecosystem, classifier, grower demos, conditional geofencing preview, and protected admin sign-in,
to keep the main scroll concise and accessible,
accepting a denser grower subsection while retaining explicit demo and planned-capability labels.

## Package the existing three-service deployment

**Date:** 2026-12-04
**Status:** Accepted
**Files:** render.yaml, backend/api_server/check_deployment.py, frontend/.env.production.example, docs/technical/reference/deployment/vercel-render-neon.md

In the context of deploying the combined FYP application, facing monorepo roots,
large inference assets and existing guarded Neon setup, we decided for a root
Render Blueprint with a model preflight and explicit production environment guide,
to retain server-only Next.js database access and single-worker Python inference,
accepting manual database provisioning and capacity checks before a hosted release.

## Make FYP the combined NIC and administration application

**Date:** 2026-12-02
**Status:** Accepted
**Files:** frontend/src/app/, frontend/src/components/, frontend/src/theme/, frontend/messages/, PRODUCT.md, DESIGN.md

In the context of combining the NIC visit experience with the completed FYP administration features,
facing two independently evolved Next.js applications with shared classifier foundations,
we decided to keep the FYP backend, models, database, authentication, administration, and live demo as the functional source of truth and migrate the NIC theme and public routes into its frontend,
to preserve operational behavior while presenting one coherent Fruitelligence product,
accepting a curated component and translation merge instead of copying either application wholesale.

## Organize the workspace by use case

**Date:** 2026-11-08
**Status:** Accepted
**Files:** AGENTS.md, docs/INDEX.md, docs/tooling/directory-migration.json

In the context of maintaining FYP and pitching applications with shared models,
facing mixed root documents, prototypes, and experiments, we decided to retain
the three active application paths, categorize documents centrally, and preserve
older work in research and archives, accepting additional labelled reference
copies to keep pitching documentation portable in its independent Git repository.

## Use Neon with server-owned FYP persistence

**Date:** 2026-11-08
**Status:** Accepted
**Files:** frontend/src/lib/db/, frontend/drizzle/, frontend/scripts/db-*.ts

In the context of the approved FYP accounts/admin plan, facing the need to retain
questionnaire answers and scan details, we decided for Neon PostgreSQL 17,
Drizzle migrations, and a restricted server-only pg role, accepting explicit
server authorization work because the browser must not hold database credentials.
This supersedes the unimplemented Supabase proposal. Better Auth 1.7.18 supplies
the generated account/MFA tables; its handlers arrive in Phase 8. Development
has fictional data and separate credentials; production migration waits for Phase 11.

## Require verified account consent and session-specific admin MFA

**Date:** 2026-11-09
**Status:** Accepted
**Files:** frontend/src/lib/auth/, frontend/src/app/admin/, frontend/src/app/api/auth/

In the context of public FYP access and a private administrative switch, we
decided to serve Better Auth from the Next.js server, require versioned storage
consent at registration, and enforce the access switch on both the homepage and
classifier API. Admin authorization checks current membership and per-session
authenticator proof with eight-hour absolute and thirty-minute idle deadlines.
Gmail SMTP is the temporary verification/reset sender; its App Password setup
remains on the Phase 8 to-do list by user request. Production rollout waits for
the deployment phase.

## Defer admin MFA until Gmail SMTP is ready

**Date:** 2026-11-09
**Status:** Accepted (temporary)
**Files:** frontend/src/lib/auth/, frontend/src/app/admin/login/, frontend/.env.local.example

In the context of administrator access before the Gmail sender is configured,
facing a blocked authenticator enrollment flow, we decided to allow password
login while `ADMIN_MFA_REQUIRED=false` and retain the eight-hour absolute and
thirty-minute idle limits. Setting the flag to `true` requires working Gmail
SMTP and restores per-session authenticator proof. This temporarily supersedes
the Phase 8 MFA requirement at the user's request; public registration still
cannot grant administrator membership.

## Collect only consented manual FYP activity

**Date:** 2026-11-09
**Status:** Accepted
**Files:** frontend/src/lib/collection/, frontend/src/app/api/profile/,
frontend/src/app/api/classify/, frontend/src/app/api/subscribe/

In the context of a functioning admin portal with health and scan records,
facing guest privacy and frequent automatic camera inference, we decided to
store questionnaire answers only after account or explicit guest consent and
to record only manual requests with a unique scan ID. Guests can use a session
without storage, automatic live inference is excluded, and inactive visitor
records expire after 180 days. Newsletter subscriptions remain independent.

## Use authorized server queries for the FYP admin portal

**Date:** 2026-11-09
**Status:** Accepted
**Files:** frontend/src/lib/admin/, frontend/src/app/api/admin/,
frontend/src/components/admin/

In the context of a usable portal for consented FYP activity, facing sensitive
health answers and export/delete operations, we decided to keep all filtering,
pagination, detail reads, CSV generation, and mutations behind server-side
administrator checks. Sensitive reads and changes create audit records; the
browser receives only authorized, uncached responses. Portal data comes from
Neon rather than the orchard mock, which remains a visual reference.

## Gate FYP production setup on its recorded Neon endpoint

**Date:** 2026-11-09
**Status:** Accepted
**Files:** frontend/scripts/db-common.ts, frontend/scripts/db-migrate.ts,
frontend/scripts/db-permissions.ts, frontend/scripts/db-check.ts,
frontend/scripts/admin-create.ts, frontend/neon.project.json

In the context of deploying the completed FYP portal, facing separate Neon
branches and a dirty shared workspace, we decided to require an explicit
`--production` option, `APP_DATABASE_ENV=production`, and the recorded production
host, database, and owner role before production setup commands can connect.
The runtime role uses a separate pooled credential; deployment uses an isolated
checkout to exclude unrelated workspace edits. This adds manual release steps
but prevents a development command or owner credential from silently becoming
the production runtime connection.

## Add Google onboarding while SMTP setup is deferred

**Date:** 2026-11-10
**Status:** Superseded by "Keep public access guest-only and retain private administration"
**Files:** frontend/src/lib/auth/config.ts, frontend/src/components/auth/AuthForm.tsx,
frontend/src/lib/auth/account-service.ts, frontend/docs/phase-8-accounts.md

In the context of public registration blocked by deferred Gmail SMTP setup,
we decided for Google OAuth through the existing Better Auth server, with
explicit versioned consent bound to OAuth server state and account linking
disabled, accepting Google Cloud credential setup before real onboarding.
Google-only account controls require a verified session created within five
minutes; password accounts retain password confirmation and admin protections.

## Keep public access guest-only and retain private administration

**Date:** 2026-11-10
**Status:** Superseded in part by "Restore optional Google accounts without application MFA"
**Supersedes:** Add Google onboarding while SMTP setup is deferred
**Files:** frontend/src/lib/auth/, frontend/src/lib/collection/service.ts,
frontend/src/app/, frontend/src/components/auth/

In the context of removing public accounts from fruitelligence.vercel.app,
we decided for guest-only public access and administrator-only authentication
through /admin, accepting the loss of public account controls and cross-device
history. Public auth routes are disabled, stored accounts are preserved, and
health collection uses explicit guest consent rather than existing auth cookies.

## Restore optional Google accounts without application MFA

**Date:** 2026-11-12
**Status:** Superseded by "Use immutable username accounts with owner-scoped progress"
**Supersedes:** Guest-only public account policy and earlier application MFA requirements
**Files:** frontend/src/lib/auth/, frontend/src/lib/collection/service.ts,
frontend/src/components/auth/GoogleAuthForm.tsx, frontend/docs/public-access.md

In the context of restoring public signup while SMTP remains deferred,
we decided for one disclaimer checkbox and Google button using existing Better
Auth, with atomic identity/visitor/consent provisioning and no account linking,
to provide optional accounts while keeping guest inference independent of auth.
At the user's request, application MFA is excluded; administrator password,
membership and session protections remain, accepting dependence on Google for
public sign-in and separate console credential setup. Repeat login never renews
withdrawn storage consent, guest histories are not merged, and old public sessions
predating the fixed restoration boundary require fresh Google authentication.

## Archive unused auth experiments while planning basic accounts

**Date:** 2026-11-12
**Status:** Accepted for planning and archiving; username/password implementation pending
**Files:** frontend/docs/basic-accounts-plan.md, frontend/archive/auth-experiments/

In the context of the user's request to simplify public accounts to username and
password, we decided to plan reuse of Better Auth sessions/hashing and existing
profile/scan ownership, and archive unused SMTP modules and historical Google
documents, accepting that active Google code stays until its replacement is
implemented so this archive step does not break runtime callers. The next scope
excludes SMTP/OAuth/MFA and defines progress as saved profile and scan activity;
it does not yet change the deployed or local authentication implementation.

## Use immutable username accounts with owner-scoped progress

**Date:** 2026-11-12
**Status:** Accepted
**Supersedes:** Restore optional Google accounts without application MFA; basic-account planning-only status
**Files:** frontend/src/lib/auth/, frontend/drizzle/0005_basic_username_accounts.sql, frontend/src/components/auth/

In the context of optional accounts without external identity or email setup,
facing Better Auth's required internal email model and post-commit hooks,
we decided for a server-owned registration capability, random `.invalid` addresses,
and credential/visitor/consent writes in the library's real Drizzle transaction,
to achieve atomic signup and private immutable-ID ownership, accepting no public
recovery or automatic legacy-provider conversion. Lowercase constraints and a
normalized unique index resolve username races; progress reuses consented scans
and profiles while preserving guest isolation and verified administrator access.

## Use a configurable pattern for administrator sign-in

**Date:** 2026-11-12
**Status:** Accepted
**Supersedes:** Administrator password login in the earlier access decisions
**Files:** frontend/src/lib/auth/admin-pattern.ts, frontend/src/components/auth/PatternLock.tsx, frontend/src/components/auth/AdminSettingsPanel.tsx

In the context of making administrator access visually distinct, facing an
existing password-backed flow and the need for recovery, we decided to verify a
six-to-nine-dot pattern through a rate-limited Better Auth endpoint, store only
the primary pattern hash, and keep a separate recovery pattern in server-only
configuration. The protected settings page can rotate the primary pattern and
revokes other administrator sessions, while membership, verified email, the
eight-hour absolute limit, and the thirty-minute idle limit remain authoritative.

## Keep workbench image drafts local to each administrator

**Date:** 2026-11-13
**Status:** Accepted (workbench Phase 1 only)
**Files:** frontend/src/lib/model-workbench/storage.ts, frontend/src/components/admin/ModelWorkbench.tsx

In the context of collecting labelled date photographs before server transfer,
facing large binary files, browser eviction, and concurrent administrator tabs,
we decided for owner-scoped IndexedDB drafts with original Blobs, atomic revision
checks, and a versioned binary backup archive, accepting browser-local storage
and a dedicated backup format to preserve image bytes without extra dependencies.
The server-verified account selects the draft; account separation is not browser
encryption. Retraining and candidate inference remain later phases.

## Stage workbench originals in Neon with an outbound leased connector

**Date:** 2026-11-13
**Status:** Accepted (workbench Phase 2; timer start point superseded by "Start readiness estimate when submission is queued")
**Files:** frontend/src/lib/model-workbench/service.ts, frontend/drizzle/0007_workbench_staging.sql, backend/model_workbench/connector.py

In the context of the user's request to use Neon's existing 1 GiB allowance,
facing an offline local machine and shared database capacity, we decided for
temporary 1 MiB Postgres bytea chunks with atomic payload reservations, a
500,000,000-byte staging budget, and an 850,000,000-byte database guard, accepting
extra HTTP/SQL operations and the need to monitor project-wide storage separately.
The connector uses a hashed-token website API and renewable leases rather than
direct SQL credentials or inbound tunnels, to preserve exact originals and safe
retry/receipt behavior. The original verified-receipt timer policy is superseded
by the decision below; training and candidate inference remain separate work.
This extends the local draft decision without changing its storage or existing
public classifiers.

## Start readiness estimate when submission is queued

**Date:** 2026-11-13
**Status:** Accepted
**Files:** frontend/src/lib/model-workbench/service.ts, frontend/src/components/admin/WorkbenchTransfer.tsx

In the context of showing a readiness timer for each submitted dataset revision,
facing variable connector availability and externally run training, we decided
for a server-issued 45-minute estimate beginning when the fully verified upload
is finalized into Neon, and to retain that deadline across local receipt, to
show a consistent per-revision countdown after refresh, accepting that the
estimate can expire before training or validation completes because it is not a
guarantee of model readiness.

## Prepare reviewed original groups before generating training views

**Date:** 2026-11-13
**Status:** Accepted
**Files:** backend/model_workbench/preparation/pipeline.py, backend/model_workbench/preparation/images.py

In the context of implementing the user's Fruitelligence preparation report,
facing small datasets, near-duplicate leakage and immutable submission labels,
we decided for explicit recorded review, DCT pHash candidates and capture groups,
then grouped original splits before training-only saved augmentation, accepting
a human review step and additional local derived files to preserve traceability.
Class IDs/order come from the received manifest. The report's RGB 224-pixel
aspect fit with black padding is shared with EfficientNetV2-S candidate inference;
the public classifier's preprocessing remains independent. Training remains external.
External Safetensors publishing reuses the separate receiver's authenticated
chunk/import/finalize protocol, accepting HTTP transfer overhead to avoid a
second registry or cross-process mutation of the receiver's local store.

## Isolate versioned candidate models behind a separate receiver

**Date:** 2026-11-13
**Status:** Accepted (workbench Phase 3)
**Files:** backend/model_workbench/candidate_receiver.py, backend/model_workbench/candidate_service.py, frontend/src/lib/model-workbench/candidate-http.ts

In the context of importing externally trained workbench models, facing an
outbound-only dataset connector and untrusted weights, we decided for a separate
authenticated single-worker receiver, chunked Safetensors, immutable submission
bindings and atomic activation, accepting a separately started local service
and a securely reachable receiver requirement for hosted operation. At the user's
request, the contract supports MobileViT-S and EfficientNetV2-S with explicit
preprocessing; EfficientNet shares the coordinated preparation helper, accepting
that increment as a dependency to keep training and inference transformations
identical. Public models, routes and scan history remain independent.

## Make administrator sign-in discoverable from public login

**Date:** 2026-11-13
**Status:** Accepted (accounts/access Phase 8 follow-up)
**Files:** frontend/src/app/login/page.tsx, frontend/src/app/admin/login/page.tsx

In the context of helping administrators find the portal, facing separate public
username/password and administrator email/pattern flows, we decided for a
server-translated secondary section linking to the existing administrator login
and a return link, accepting a publicly visible administrator entry to improve
navigation while keeping all existing authorization and session checks intact.

## Version label folders and three-way original splits

**Date:** 2026-11-13
**Status:** Accepted (workbench preparation follow-up)
**Files:** backend/model_workbench/preparation/pipeline.py, backend/model_workbench/publishing.py

In the context of preparing reviewed date photographs for external model training,
we decided to name class folders from their submitted labels and split independent
original groups toward 70% training, 15% validation and 15% testing before
augmentation. We require three groups per class, record achieved percentages in
a versioned manifest, and keep class UUIDs and indices authoritative. This
accepts that small grouped datasets may need more originals before preparation.

## Report workbench training independently of dataset delivery

**Date:** 2026-11-13
**Status:** Accepted (shared Model demo Phase 1)
**Files:** frontend/src/lib/db/workbench-schema.ts, frontend/src/lib/model-workbench/service.ts, frontend/src/components/admin/WorkbenchModelDemo.tsx

In the context of showing the same submission progress on every administrator
device, facing local exports that cannot establish a website receipt, we decided
to store explicit administrator-reported training status beside the Neon
submission while keeping delivery status and model import authorization separate.
This avoids inferring training from the 45-minute estimate, accepting that an
operator must update the status until the external trainer reports it directly.

## Separate FYP, pitching, and date exhibition projects

**Date:** 2026-11-26
**Status:** Accepted
**Files:** AGENTS.md, docs/INDEX.md, frontend/src/components/sections/ClassifierSwitcher.tsx

In the context of three Fruitelligence directions with different interfaces and
model scope, facing one repository that hosted both frontends and a shared API,
we decided to keep this repository as the FYP project with its original UI and
complete date and fruit backend, move the independent pitching frontend to a
sibling project with its own backend copy, and create a dates-only exhibition
copy. This makes the projects independently editable, accepting duplicated
model artifacts and the need to update each backend separately.

## Publish the date training run with Git LFS

**Date:** 2026-11-26
**Status:** Accepted
**Files:** .gitattributes, .gitignore, mobilevit_s_holdout_20261113_125208/

In the context of publishing the FYP's supporting training material, facing
checkpoints larger than ordinary source files and a duplicate ZIP archive, we
decided to track the extracted checkpoints with Git LFS and keep their reports
in Git. We leave the byte-identical ZIP local, accepting LFS storage and download
requirements to avoid storing the same training run twice.

## Release version-3 operations after database readiness

**Date:** 2026-12-04
**Status:** Accepted
**Files:** frontend/.env.production.example, frontend/scripts/db-check.ts, docs/technical/reference/deployment/vercel-render-neon.md

In the context of deploying version-3 farm operations, facing new tables,
column-scoped runtime grants and unprovisioned sites, we decided to retain the
Vercel/Render/Neon split, check the expanded permission contract, and enable
`OPERATIONS_LIVE` only after migrations and assignment provisioning, accepting
a staged activation step to preserve the existing accounts and classifier.

## Isolate the FYP database in Fruitelligence DB

**Date:** 2026-12-04
**Status:** Accepted
**Files:** frontend/neon.project.json, frontend/scripts/db-common.ts, frontend/scripts/test-deployment-guards.ts

In the context of connecting the merged FYP app to a new Neon project, facing
an existing production database and endpoint-specific migration guards, we
decided to record the confirmed Fruitelligence DB project with separate
production/development branches and a metadata-driven owner role, preserving
the old project and the 32-character runtime password requirement. Both new
branches received the existing 15 migrations and the PostGIS companion. The
production runtime role was rotated to a 64-character random password and
verified with restricted grants; provider deployment and site activation remain
separate steps.

## Integrate final-v4 behind the existing production gates

**Date:** 2026-12-04
**Status:** Accepted
**Files:** frontend/scripts/db-check.ts, frontend/drizzle/0015_geofencing_preview_storage.sql, docs/technical/reference/deployment/vercel-render-neon.md

In the context of integrating `final_v4_fyp` into the deployed FYP application,
facing a new preview table and existing protected operations, we decided to
apply migration 0015 and its column-scoped runtime grants while leaving
`OPERATIONS_LIVE=0` and the loopback geofencing preview disabled on Vercel,
accepting a separate operator activation step for real site assignments.

## Isolate the public geofencing demo in each browser

**Date:** 2026-12-04
**Status:** Accepted
**Files:** frontend/src/lib/operations/geofencing-browser.ts, frontend/src/components/operations/GeofencingWorkspace.tsx, frontend/src/app/api/geofencing-preview/route.ts

In the context of allowing visitors to preview final-v4 geofencing online,
facing a single shared demo row and ephemeral server files, we decided for
browser-local synthetic state with the production preview API closed, to keep
visitors isolated from each other and real farm data, accepting that practice
traces are available only in the creating browser and do not issue public QR.

## Resolve public UX audit issues without changing the orchard system

**Date:** 2026-12-04
**Status:** Accepted
**Files:** frontend/src/components/auth/, frontend/src/components/operations/GeofenceDrawing.tsx, frontend/src/components/operations/GeofenceMap.tsx, frontend/messages/

In the context of addressing the public UX audit as one pass, facing dark-mode
contrast failures, pointer-only boundary creation and unreliable third-party
tiles, we decided to reuse semantic orchard tokens, add coordinate-based drawing,
and fall back between attributed tile sources with a visible recovery state.
The Ecosystem claim now distinguishes planned commerce from available features,
accepting that map images remain a network dependency while map features remain
usable from the coordinate overlay if both sources are unavailable.

