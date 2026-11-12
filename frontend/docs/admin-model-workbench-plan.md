# FYP admin model workbench: three-phase implementation plan

**Date:** 2026-11-13

**Status:** Phase 1 implemented locally; Phases 2 and 3 remain proposed.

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

## Phase 2 — Dataset transfer and a persistent 45-minute estimate

**Deliverable:** Retrain transfers a frozen dataset snapshot to the local server
and exposes its receipt and estimated wait inside the portal.

### Transfer alternatives

| Option | Works when | Tradeoff / recommendation |
| --- | --- | --- |
| Same-origin Next.js proxy to local receiver | FYP Next.js and the receiver run on the same PC, or a trusted reachable LAN | **Recommended first implementation.** Browser calls admin API; server forwards to a fixed configured receiver. No browser CORS setup or public tunnel needed. |
| Authenticated HTTPS tunnel or private network | Hosted Next.js can reach a configured endpoint on the training PC | Native browser UX; requires endpoint authentication, availability, limits, and careful tunnel/network configuration. Keep destination and credentials server-side. |
| Local connector pulls queued data | Hosted site plus durable staging storage and a connector running on the PC | Strong hosted option without inbound PC access. Connector makes outbound authenticated requests. Requires staging, retention/cleanup, connector lifecycle, and job coordination. Browser-only drafts cannot be pulled while the browser is closed. |
| Direct browser upload to localhost/LAN | Browser and receiver are on the same machine/network | Possible but less reliable across browsers due to CORS, HTTPS/mixed-content and local-network permissions. Do not make this the default. |
| Archive export and local import | Offline or disconnected PC | Simple recovery path, but manual; alone it does not satisfy the automatic Retrain transfer requirement. |

A deployed website's server-side `localhost` refers to its hosting environment,
not the administrator's PC. Implement the first option for the initial local FYP
delivery, launched with the existing frontend selection command. Choose and
validate a hosted transport before claiming support for a deployed portal; the
alternatives above are not all mandatory implementations in this increment.

### Transfer contract and behavior

1. Freeze the current draft into an immutable submission revision. Include a
   versioned manifest with dataset/revision IDs, stable class IDs, display names,
   image IDs, byte counts, checksums, ordered label mapping, and class count.
   Require images for every included variety subsection; resolve empty sections
   before submission. Later edits belong to a new revision and cannot change a
   submitted job or its inference class count.
2. Use bounded batches/chunks with progress and retry instead of one unbounded
   request. Upload limits must fit the selected host's body/time limits. Finalize
   only after the receiver verifies all expected images and manifest checksums.
3. Proposed admin route family: `/api/admin/model-workbench/submissions` for
   create/upload/finalize/status. Forward to a separate receiver module in the
   shared backend. Generate a server-owned job ID and use idempotency keys so
   repeat clicks, retries, and uncertain responses cannot create duplicate jobs.
4. Protect routes with current admin membership, same-origin mutation checks,
   request limits, and authenticated service-to-service calls. Use fixed
   server-configured destinations, never a browser-supplied proxy URL. Sanitize
   labels/filenames; reject traversal and unsafe archive entries. Bind the local
   receiver to loopback by default and keep it outside public inference access.
5. Store received files, manifests, and job metadata in an ignored local runtime
   directory, not Git or browser memory alone. Retain failed drafts for retry;
   deleting a browser draft must not silently delete a received dataset. Provide
   explicit cleanup of abandoned uploads and completed server datasets.
6. Start the **45-minute estimate after verified server receipt**, excluding
   upload time. Persist server-issued `receivedAt` and `estimatedReadyAt`.
   Calculate remaining time from the timestamp after refresh/tab suspension;
   do not depend on 2,700 decrementing browser ticks.
7. Show states: Draft → Uploading → Received / awaiting external training →
   Awaiting model → Model ready, plus transfer-failed and model-invalid states.
   At zero, show “Estimated time elapsed; awaiting model.” Never infer completion
   or invent training progress. An early valid model can become ready immediately.
8. Poll job status while the view is active with bounded backoff. Reauthorize
   after session expiry; preserve the submission ID to reconnect. Keep image
   bytes out of audit logs and record only job/action identifiers and outcomes.

**Acceptance:** local receiver confirms byte/checksum parity; disconnect/retry,
duplicate submission, oversized payload, invalid labels, expired session, reload,
and elapsed timer behave correctly. No training process is started. A verified
receipt can be tested with a receiver fixture before any training code exists.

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
