# FYP admin model workbench: three-phase implementation plan

**Date:** 2026-11-13

**Status:** Phases 1–3 implemented and verified locally. Not deployed.

## Phase 3 delivery — 2026-11-13

The workbench now has separate Dataset, Retraining, and Model demo views while
keeping browser drafts mounted. Model demo imports a JSON metadata file and
non-executable Safetensors weights through bounded admin-authorized requests,
then tests the candidate using upload/camera input, dynamic variety labels,
confidence, probabilities, model version and submission revision. Candidate
predictions do not enter public scan history or health/nutrition guidance.

The Phase 1/2 prerequisite review found no redesign blocker. Phase 3 adds an
owner-scoped reader for the frozen received manifest; it remains valid after
cloud image cleanup and refuses cancelled or unreceived submissions. Candidate
readiness is separate from Phase 2 delivery states and the 45-minute estimate.

A standalone authenticated single-worker receiver on port 8001 stages and
validates imports, checks exact ordered class binding, architecture, safe tensor
keys/shapes/dtypes, hashes, finite tensors and warm-up outputs, and atomically
activates a valid candidate. Historical model IDs cannot identify new weights;
invalid replacements retain the previous valid candidate. Model weights stay
on ignored local disk, outside Neon dataset staging. Public inference modules
and routes remain independent.

At the user's explicit coordination request, supported artifacts include
MobileViT-S (`timm-1.0.29`, stretch resize, 64 MiB) and EfficientNetV2-S
(`torchvision-0.28.0`, aspect-fit/black padding, 128 MiB), both at 224 RGB.
EfficientNet calls the coordinated pipeline increment's shared standardization
helper, including EXIF handling, black alpha compositing and LANCZOS padding.
This extends the original MobileViT-only proposal; the preparation increment
must also be present for EfficientNet inference. No training execution is added
by this Phase 3 change.

Initial receiver setup is local. A hosted website needs a securely reachable
candidate origin; the outbound dataset connector cannot serve inference.
See [operations](model-workbench-setup.md) and
[artifact and producer protocol](model-workbench-artifact.md). Compatibility
fixtures cannot establish model accuracy: a real externally retrained artifact
is still required to validate that handoff.

Validation passed: final FYP production build and TypeScript; i18n checks;
targeted ESLint; 32 dataset service checks; 38 candidate HTTP boundary/contract
checks; 55 actual-component browser checks across English 1440/768/390 and
Urdu/Arabic RTL 390; and 15 receiver tests using real MobileViT-S/EfficientNetV2-S
constructors and HTTP imports/inference. Receiver tests include two class counts,
shared-preprocessing equivalence, immutable revisions/model IDs, restart
validation and corrupt/non-finite replacement recovery. Screenshots were reviewed.
The existing Next native SWC warning remains; the WASM fallback completed the build.

Prerequisite/regression checks also passed: 12 Phase 1 browser storage/archive
checks, 36 Phase 2 HTTP checks, 18 connector tests and 13 existing public
date/fruit/gate/timing tests. The browser demo harness mocks transport; real
receiver HTTP tests establish inference wiring, not an authenticated deployed
portal or real external training handoff. Stop after the Phase 3 commit for review.

## Phase 2 delivery — 2026-11-13

Retrain now freezes the current revision and uploads original image bytes in
1 MiB chunks to four dedicated Neon staging tables. The portal supports upload
pause/resume, capacity reporting, retained job status, confirmed cancellation,
and an estimated 45-minute countdown beginning when the verified upload is queued
in Neon. The countdown continues during connector delay; it does not confirm that
external training or model validation has completed.
All new interface text is translated into English, Urdu, and Arabic.

The outbound Python connector downloads through authenticated website endpoints,
checks the manifest and every original file, and atomically publishes a local
dataset. Renewable leases prevent concurrent workers from acknowledging stale
downloads. Failed downloads can be reclaimed; receipt retries are idempotent.
No training or candidate-model inference is started by this implementation.

Migration `0007_workbench_staging` and restricted runtime grants were applied to
the recorded development branch only. The project reports a 1 GiB allowance;
the application reserves at most 500,000,000 payload bytes with an additional
850,000,000-byte database-size guard. This leaves headroom but cannot certify
project-wide capacity across other branches. Pending datasets expire after seven
days; received bytes become eligible for deletion after 24 hours through the
existing daily retention endpoint. Local draft and delivered local files remain
independent of cloud cleanup. See [setup and operations](model-workbench-setup.md).

Validation: production build; 27 SQL/image/service checks; 36 HTTP boundary
checks; 18 Python connector tests; existing database/auth checks and translation
checks. A real development website/Neon/Python integration passed 13 checks,
including concurrent claims, failed-download recovery, exact original hashes,
and receipt timestamps. The actual transfer component passed 20 isolated browser
checks, with English layouts at 1440/768/390 pixels and Urdu/Arabic RTL at 390.
Viewport screenshots were reviewed; full-page RTL capture had a tool artifact.
The browser harness mocks transport; the separate live integration verifies it.

Stop after the Phase 2 commit for review before candidate-model implementation.

## Phase 1 delivery — 2026-11-13

The admin portal now includes Model workbench → Dataset. Administrators can
create, rename, and remove varieties; upload original JPEG/PNG/WebP photographs;
preview/remove images; and restore owner-scoped IndexedDB drafts after reload.
Duplicate labels, duplicate/conflicting image hashes, invalid images, and
configured limits are checked before accepting additions.

Drafts support `.avdataset` binary backup export/import without recompression,
storage estimates/persistence requests, quota-failure recovery, concurrent-tab
revision checks, and a confirmed reset limited to an owner's damaged draft.
Unsaved drafts remain mounted when switching portal views; browser navigation
and administrator sign-out warn before discarding pending work. The interface
is translated into English, Urdu, and Arabic. Retrain remains disabled, with no
dataset upload, timer, model import, inference, or backend changes in this phase.

Limits: 50 varieties, 500 photographs, 10 MiB per image, 200 MiB per draft,
64–8,192 pixels per side, and 25 million pixels per image. Backup imports verify
the versioned manifest, exact byte ranges, checksums, dimensions, labels, and
image decoding before replacing the current draft after confirmation.

Validation completed:

- `npm.cmd run build`: passed, including TypeScript and route generation.
  The existing native Next SWC binding warning remains; its WASM fallback built
  successfully. Native tooling/browser checks required execution outside the
  restricted Windows sandbox.
- `npm.cmd run i18n:check`, targeted ESLint for all changed application files and
  the new browser runner, and `npm.cmd run test:auth`: passed.
- `npm.cmd run test:workbench`: 12 real-browser storage/image/archive/recovery
  checks passed. Requires installed Chrome/Edge; an alternate executable can be
  supplied with `WORKBENCH_TEST_BROWSER`.
- An isolated browser harness using the actual component and translations passed
  21 UI checks, including keyboard submission, reload, owner isolation, quota
  recovery, native backup file import, damaged-draft reset, and no horizontal
  overflow at 1440/768/390 pixels or Urdu/Arabic RTL at 390 pixels. Screenshots
  were reviewed. This harness is not a deployed authenticated-portal E2E test.

Stop after the Phase 1 commit for review before starting server transfer.

## Scope and experience

Add a **Model workbench** section to the academic FYP admin portal, with three
internal views: **Dataset**, **Retraining**, and **Model demo**. Administrators
create a variety subsection, enter its correct name, and add date photographs.
They can add more variety subsections at any time. Names are human-provided
training labels; predictions must never silently become training labels.

The workbench gets a newly created inference pipeline. For each submitted
revision, its number of date-type subsections defines the candidate model's
class count and ordered label mapping. For example, five submitted date types
require five output classes; adding a sixth requires a new submission and a
compatible six-class model. An existing model keeps its own revision's mapping
until a validated replacement is received.

All input, previews, submission, status, model import, and classification stay
inside the website. No Google Forms, Drive pages, embedded Google pages, or
external navigation is required. Reuse the admin theme, responsive controls,
English/Urdu/Arabic translations, RTL behavior, and current administrator access.
"User" in this feature means an authenticated, enabled administrator.

Application scope is [frontend](../) plus additive integration in the shared
[backend](../../backend). The independent pitching application is excluded.
The current public classifier, its models, live demo, account history, and
consented activity collection must continue to behave as they do today.

**Excluded:** training scripts, optimizer settings, dataset augmentation,
automatic training execution, model accuracy evaluation, and promotion of the
candidate model into the public classifier. Returning a model is an external
handoff; this plan implements receiving, validating, and using that artifact.
The Retrain action submits a dataset and starts an estimated wait; it does not
implement training or assert that training has actually started.

## Existing integration points

- [AdminPortal](../src/components/admin/AdminPortal.tsx) currently has seven tabs;
  add a workbench view outside its generic database-list loading/filter logic.
- [Admin page](../src/app/admin/page.tsx) already checks administrator access;
  apply equivalent checks independently to every new server endpoint.
- [AIClassifierDemo](../src/components/sections/AIClassifierDemo.tsx) provides the
  visual reference for upload/camera capture and prediction results.
- [Public classify proxy](../src/app/api/classify/route.ts) forwards to FastAPI
  and can record public scans. The workbench needs separate admin endpoints.
- [Shared inference service](../../backend/api_server/main.py) currently checks
  the public date checkpoint against eight fixed classes. Create a new workbench
  inference module with its own model construction, loading, preprocessing, and
  prediction path. Its output count and ordered labels come from the submitted
  workbench revision and must match the returned artifact. The existing public
  inference pipeline remains independent.

The earlier backend restriction remains the default outside this feature. The
requested shared-backend scope permits planning additive receiver and candidate
inference work, without replacing existing inference routes or training models.

## Phase 1 — Native dataset collection and browser drafts

**Deliverable:** a usable Dataset view inside the admin workbench.

1. Add/remove variety subsections, each with a required name, stable internal
   class ID, image count, thumbnails, bulk image input, and per-image removal.
   Confirm destructive actions; reject blank or duplicate normalized labels.
2. Validate file signatures, decodability, supported formats, dimensions, and
   configured file/dataset size limits. Do not silently recompress training
   originals. Flag exact duplicate images, including conflicting labels.
3. Store image Blobs and metadata in **IndexedDB**, scoped by administrator ID
   and draft ID. Do not use localStorage/base64 for image collections. Track
   draft schema version, image IDs, checksums, labels, sizes, and timestamps.
4. Display storage usage and handle quota denial, failed writes, and unavailable
   persistent storage. Request persistent browser storage where supported.
   Explain that drafts belong to this browser/origin and can be lost if site
   data is cleared. Provide an in-site archive export/import for backup.
5. Restore drafts after reload; offer explicit clearing, hide drafts across
   different admin accounts, and revoke thumbnail object URLs when finished.
   Account scoping is application isolation, not encryption against someone
   with access to the same browser profile.
6. Keep local editing separate from server operations. Cached drafts do not
   authorize an upload after an administrator session expires.

**Acceptance:** create multiple varieties, add/remove images, reload and restore
them, recover from storage failure, and verify account isolation, translation,
keyboard operation, and mobile/RTL layout. Retrain remains disabled until Phase 2.

## Phase 2 — Neon dataset staging, server pull, and a 45-minute estimate

**Deliverable:** Retrain uploads a frozen dataset snapshot to Neon Postgres. A
local connector pulls it through authenticated website endpoints, verifies
receipt, and updates the admin portal. Training execution remains excluded.

**Direction updated 2026-11-13:** use the existing Neon project's 1 GB Postgres
allocation for temporary dataset files. This supersedes the original direct
push recommendation. Phase 1 drafts and Phase 3 inference remain unchanged.

### Selected transport and alternatives

| Option | Decision / tradeoff |
| --- | --- |
| Neon Postgres staging plus an outbound local connector | **Selected.** Upload while the PC is offline; pull when it returns online. No inbound PC port, tunnel, or Google navigation. |
| Direct SQL pull | Possible with a dedicated restricted database role; not the default. Website endpoints avoid giving the local connector database credentials or coupling it to the schema. |
| Direct proxy / HTTPS tunnel | Previously considered; not required with Neon staging. |
| Native archive export/import | Keep Phase 1's backup path; this does not replace automatic delivery. |

The connector lives beside the shared backend and calls the configured FYP
application origin over HTTPS. Loopback HTTP is allowed for local development.
It downloads into an ignored backend runtime directory. After upload finalizes,
the browser can close; the website and Neon must remain reachable for the pull.
Starting the connector does not start training.

### File storage and capacity

1. Store original image bytes in dedicated Postgres `bytea` chunk rows through
   the existing server-only `pg`/Drizzle stack. Do not store base64 strings,
   browser object URLs, one giant archive row, or model weights in these tables.
2. Proposed separate tables: `workbench_submissions` (owner, immutable manifest,
   revision, ordered classes/count, expected bytes, state and timestamps),
   `workbench_images` (class/image IDs, name, format, dimensions, size and hash),
   `workbench_image_chunks` (image/chunk IDs, bytes and hash), and
   `workbench_pull_leases` (connector, expiry and receipt). Add reviewed foreign
   keys, unique chunk keys, state transitions and explicit runtime grants.
   Metadata/status queries must never select image bytes.
3. The 1 GB is a **project-wide Postgres allowance**, shared with existing app
   data and other project branches, not 1 GB reserved for images. Confirm actual
   project usage before implementation. Retain the 200 MiB-per-draft limit and
   propose **500,000,000 bytes maximum across all staged image payloads**,
   reduced if existing usage requires it. This is a proposed app budget, not
   verified available capacity. Leave room for indexes, TOAST, app growth,
   incomplete uploads and branch changes.
4. Atomically reserve the manifest's expected bytes before upload. Count uploaded
   bytes plus remaining reservations without double-counting retries, under a
   shared quota lock. Check measured database/table usage too; one database-size
   query cannot certify remaining provider capacity across the whole project.
   Reject over-budget uploads early and preserve the browser draft. Handle
   provider storage, compute and network-limit errors without losing retry state.
5. Display staged bytes, configured ceiling, submission size and capacity errors
   inside the portal. Avoid fetching image bytes in job-status polling. Monitor
   network transfer as well as storage because repeated dataset pulls consume
   transfer allowance.
6. Proposed retention: incomplete or unclaimed datasets expire after seven days,
   with the deadline visible before submission. Renewed download leases protect
   active transfers from cleanup. After verified local receipt, retain cloud
   bytes for 24 hours for recovery, then delete them with scheduled cleanup and
   retain small job/receipt metadata. Expose confirmed cancellation/deletion.
   Never delete undelivered data merely because the 45-minute estimate elapsed.
   Explain that expired datasets require resubmission from a draft or backup;
   deletion need not immediately reduce provider-reported storage usage.

The foundation rule excluding images from visitor/scan tables remains in force.
These dedicated admin staging tables are a proposed exception. Update the
foundation documentation when implementing that migration; preserve existing
consented activity collection and its separate retention policy.

### Submission, pull, and status contract

1. Freeze a revision with stable class IDs, ordered names/count, expected
   image/chunk counts, sizes and checksums. Every included variety needs images.
   Later draft edits cannot change the submission or its future inference labels.
2. Use admin-protected create/chunk/finalize/status endpoints under
   `/api/admin/model-workbench/submissions`. Upload binary chunks of at most
   **1 MiB**, with metadata separately, so a 10 MiB image fits the hosted
   platform's smaller request limits. Provide bounded concurrency, progress,
   retry/resume, idempotency and session reauthorization. Independently validate
   labels, file signatures, decoding, dimensions, byte counts and whole-image
   hashes on the server before finalization. Reconstruct one bounded image at
   a time for validation, never the entire dataset in function memory.
3. Atomically finalize the verified Neon snapshot as `queued`. Show “Stored in
   Neon; waiting for server” when the PC is offline. Preserve the job ID after
   refresh/browser closure. Partial snapshots are not claimable by connectors.
4. Add a separate connector API family, such as
   `/api/internal/model-workbench/jobs`, for claim, heartbeat, manifest, bounded
   chunk download, receipt and failure operations. Authenticate a revocable,
   purpose-scoped connector token; store only its verifier on the website.
   Configure the raw token only on the local server. Never expose it to browsers,
   URLs, audit payloads, or public inference routes. No database owner/runtime
   credential is distributed to the connector.
5. Claim jobs atomically using renewable leases. Authorize every chunk and
   acknowledgement against its connector and current lease. Resume from verified
   local chunks; expired leases can be reclaimed and stale workers cannot
   acknowledge a replacement lease. Use bounded idle/offline polling backoff.
6. Download to temporary server-owned paths, not paths derived from labels or
   filenames. Reassemble and verify all hashes, lengths, counts and the immutable
   manifest revision. Promote the complete directory atomically and acknowledge
   receipt idempotently. Connector restarts must not duplicate jobs or erase
   verified files. Cleanup never races a valid active lease.
7. Start the **45-minute estimate when the complete upload is finalized and queued
   in Neon**. Persist `estimatedReadyAt` then; record `receivedAt` separately when
   the local server acknowledges verified receipt, without restarting the timer.
   Calculate remaining time from server-issued timestamps after refresh/tab
   suspension. This is an estimate for an external handoff, not proof that training
   has started.
8. Show Draft → Uploading to Neon → Queued / waiting for server → Downloading →
   Received / awaiting external training → Awaiting model → Model ready, plus
   explicit retryable failures, cancelled and expired states. At zero show
   “Estimated time reached; training and model validation may still be pending.”
   Never infer completion from the countdown. A valid early returned model can
   become ready in Phase 3.
9. Preserve enabled-admin membership checks, same-origin mutations, ownership,
   uncached private responses, audit metadata and scoped runtime permissions.
   The connector may finish a previously authorized submission without an
   interactive administrator session. Implement and test migrations on the
   recorded development branch first; production release stays separate.

**Acceptance:** upload while the PC is offline, close the browser, then pull the
dataset later and verify exact bytes and ordered labels. Cover chunk retries,
duplicate finalization, tampering, multiple connectors, lease expiry, lost
acknowledgements, expired admin sessions, quota races, abandoned-upload cleanup,
acknowledged-file retention and unauthorized access. Verify the timer starts
only on verified local receipt and survives reload. Run targeted schema,
permission and connector tests, a local end-to-end handoff, i18n checks and the
FYP build. Public date/fruit inference stays unchanged. No training code or
candidate inference is added in this phase.

### Sources checked for this revision

- [Neon plans](https://neon.com/docs/introduction/plans): current Free allowance
  includes 1 GB of Postgres storage per project and separate network/compute
  limits. Neon Object Storage has a separate allowance; it is not selected here.
- [PostgreSQL 17 binary types](https://www.postgresql.org/docs/17/datatype-binary.html):
  `bytea` stores original binary data.
- [Vercel function limits](https://vercel.com/docs/functions/limitations): current
  request/non-streamed response body limit is 4.5 MB, motivating bounded chunks.


## Phase 3 — Receive a candidate model and run its separate classifier

**Deliverable:** a newly created inference pipeline serves the Model demo using
the returned model and the submitted workbench's date-type count and labels.

1. Provide an admin-only **Import returned model** control within the website.
   Upload the artifact to the local receiver through the chosen bounded transfer
   path. Associate it with the submission ID/revision. Manual in-site import is
   sufficient now; an authenticated external producer can be integrated later.
2. Define one supported artifact contract before implementation: model ID,
   submission ID, architecture/version, weights format, ordered class IDs/names,
   input size, normalization, class count, and hashes. Initially support the
   MobileViT-S family through the new workbench model constructor with an output
   head sized to the submitted revision's date-type count; do not promise arbitrary
   architectures. Require exact agreement between the revision's ordered class
   IDs/names, artifact metadata, and model output dimensions. Existing public
   varieties are included only if explicitly present in the workbench submission;
   never append the public classifier's fixed eight labels automatically.
3. Treat uploaded weights as untrusted. Use a restricted weights-only loading
   path or a non-executable weights format; never copy the current unrestricted
   pickle loading pattern into the import route. Validate schema, tensor names,
   shapes, size, supported architecture, finite outputs, and a warm-up inference.
   These checks establish compatibility, not model accuracy.
4. Stage, validate, and activate the candidate atomically. Keep the previous valid
   candidate usable if import fails; bind each inference to a model version and
   include that version in its response. Avoid loading a model per image and
   account for CPU/RAM while both original and candidate models are resident.
5. Add a separate authenticated candidate inference route and Next.js admin
   proxy. Service authentication must also protect the backend route directly.
   Route predictions through the newly created workbench inference module.
   Implement preprocessing from the candidate's validated metadata and decode
   probabilities using its submission-bound labels. Decide date/non-date gating
   separately under this contract; do not inherit public inference assumptions.
6. Reuse the existing classifier frame for image upload/camera, preview, loading,
   variety name, confidence, and probabilities. Supply the admin endpoint and
   dynamic labels without requiring the public health questionnaire or saving
   candidate results into public scan history. Display model version and linked
   dataset revision. Disable classification until a valid model is available.
7. Unknown varieties must display their returned names without requiring hardcoded
   translation keys for user-entered labels. Hide unavailable nutrition/health
   information rather than deriving it from another variety. Translate interface
   messages through next-intl as usual.

**Acceptance:** import a compatible externally supplied/test artifact, verify its
class order and version in real candidate inference. Exercise two different
workbench date-type counts and verify the corresponding output dimensions,
probability labels, and displayed names. Confirm editing a draft does not relabel
the active model. Reject class-count/order mismatches and corrupt artifacts,
and confirm invalid replacement leaves the prior candidate working.
Verify direct backend authorization and regression-check the original date/fruit
classification and public live-demo behavior. A fixture validates wiring only;
an actual retrained artifact is required to validate the real handoff.

## Implementation checkpoints

Implement these phases in order, one at a time. At each phase, run the FYP
production build and i18n checks plus targeted validation described above; fix
failures, commit with a `feat(phase-N): ...` message, and stop for review.
These are feature-local phase numbers, separate from the earlier portal roadmap.
No application changes, backend changes, deployment, or training are performed
by writing this plan. Keep the README untouched.
