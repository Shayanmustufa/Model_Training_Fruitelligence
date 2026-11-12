> **Reference copy, 2026-11-08.** The [original in the independent pitching repository](../../../../frontend-local/docs/nic_hyderabad_implementation_plan.md) is authoritative. Links are rebased for this catalogue; refresh explicitly when the original changes.

# NIC Hyderabad showcase implementation

Approved scope: 17 October 2026. Target: this standalone `frontend-local` application.

## Delivery rules

Preserve the orchard visual identity and existing classifier/recommendation behavior. Do not modify the sibling `frontend`, Python backend, or README. Deliver one phase at a time, build this application, and stop for review before the next phase.

Working capabilities: existing fruit/date classification and recommendations, theme switching, English/Urdu/Arabic localization, and later dates-only live detection. Dashboard, farmer chat/voice, inventory, supply-chain, and notifications are clearly labelled simulations with local sample data. No geofencing, IoT, weighing, admin/database integration, or exhibition/QR/LinkedIn work.

## Phases

1. **Theme and localization — implemented and verified.** Expose theme and language controls, retain light/dark orchard tokens, localize the existing interface and accessibility labels, preserve canonical model/profile values, and support RTL and appropriate fonts. A later health-guide follow-up stores profiles in this browser and requires one before classification.
2. **Landing-page narrative - implemented and verified.** Explain the food-loss problem and each stakeholder's benefit. Add correctly scoped, dated FAO/consumer-waste sources and distinguish working capabilities from illustrative ones.
3. **Orchard-owner dashboard - implemented and verified; awaiting review.** Dedicated `/showcase` page with Orchard Dashboard, Farmer Assistant, and Notifications tabs. Only orchard owners receive a dashboard; all three tabs share illustrative batches, grades, and stock.
4. **Farmer assistant and notifications - implemented and verified with Phase 3; awaiting review.** Scripted chat, simulated voice, and replay/reset. Notifications run every six seconds, dismiss after five seconds, and pause when inactive or hidden.
5. **Quality interface — integrated locally; hosted validation pending.** The supplied nine-class EfficientNetV2-B0 model now returns fruit identity and separate A grade, B grade, or Rotten quality through the existing fruit route. Rotten is not Grade C. Showcase A/B/C batches and freshness illustrations remain demonstrations, not live predictions. See `docs/fruit_quality_integration.md`.

6. **Dates-only live detection — implemented; awaiting review.** The [Phase 6 reuse plan and delivery record](../../../../frontend-local/docs/phase_6_live_detection_plan.md) describe the ported sibling detector/controller, desktop camera sidebar, compact navigation rail, and packaged model/runtime assets. Dates mode supports Start/Stop, camera selection, real boxes, automatic variety classification, localized recovery, and resource cleanup. Manual classification remains separate.
7. **Vercel readiness - prepared ahead of Phases 5 and 6 by user request; hosted verification pending deployment.** Standalone repository-root deployment, Node 24, portable optional compiler packages, bounded same-origin backend proxies, and backend-only newsletter forwarding. Setup is documented in `docs/vercel_deployment.md`.
8. **Ecosystem vision - implemented and verified; awaiting review.** A dedicated `/ecosystem` page explains consumer guidance, grower operations, direct storefronts, POS, revenue streams, and the planned connection between growers and consumers. It is informational; orders, POS, and persistent supply-chain operations remain future capabilities.

## Phase 1 implementation notes

- `next-intl` follows the sibling application's cookie-based approach: `locale` accepts `en`, `ur`, or `ar`; unknown values fall back to English. Urdu and Arabic set `dir="rtl"`.
- Translation catalogs are self-contained in `messages/`. Display adapters translate existing date profiles, nutrition labels, countries, camera states, and recommendation explanations without passing translated strings into model lookups or health rules.
- `fruitelligence_theme` stores only the presentation preference. A bootstrap script restores it before visible content; theme state also synchronizes across browser tabs. Light remains the default.
- Fonts use `next/font` with Playfair Display/Plus Jakarta Sans, Noto Nastaliq Urdu, and Noto Naskh Arabic. Initial builds need access to download font assets.
- Decorative colors are retained. The light accent text token is darker for readable text; cards, forms, and alerts use semantic surfaces in both modes.
- No backend endpoint, classification contract, profile persistence, or model calculation changes are part of this phase.

## Verification

Run from this application's directory:

```powershell
npm run i18n:check
npx tsc --noEmit
npm run lint
npm run build
```

The catalog check validates all locale keys/types, ICU syntax and placeholders, and unexpected untranslated English. Proper names and technical identifiers have an explicit allowlist.

Review English, Urdu, and Arabic at 390, 768, and 1440 pixels in both themes. Verify theme persistence, language switching, RTL, questionnaire values, uploaded/captured images, date nutrition, fruit results, non-target rejection, and localized failures. Browser fixtures verify presentation and request contracts; they do not establish hosted model availability or accuracy. Native-language editorial review remains a separate content review.

## Phase 1 verification results ? 17 October 2026

- Production build and TypeScript checks passed.
- ESLint passed with zero errors; eight existing unused-variable/image-optimization warnings remain.
- Catalog checks passed for 474 messages in each of English, Urdu, and Arabic.
- All 35 production-browser checks passed: locale/direction and invalid-cookie fallback, theme persistence, 390/768/1440-pixel layouts, existing anchors, canonical country values, questionnaire keyboard focus/Escape/scroll restoration, date nutrition, fruit results, rejection/failure messages, localized 404s, and 12 correctly resized multipart classification requests.
- All five synthetic camera checks passed: permission-denied messages in three languages, JPEG capture/classification, and stream cleanup. No real camera or inference backend was required for these browser fixtures.
- No hydration, translation, or page runtime errors occurred in the browser suites. Reports and four review screenshots are stored locally under `.next/phase1-review/` and are not versioned.
- Health recommendation calculations, image-resizing logic, and page composition match the starting workspace. The existing local frontend foundation/assets are included with the phase commit so the application remains self-contained; transient logs, subscriber records, and environment files are excluded.

Phases 1 and 2 are complete. Phases 3 and 4 are delivered together for review; Phases 5-7 remain pending.


## Phase 2 approved implementation

- Page order: hero, problem/evidence, stakeholder benefits, existing classifier, planned capabilities, SDG alignment, team, footer.
- Hero headline: "More fruit reaching people. Less going to waste." Primary action opens the classifier; secondary action and a new navigation link target `#audiences`.
- Two sourced evidence cards distinguish global pre-retail fruit/vegetable losses (FAO: 25.4%, data year 2023) from consumer-stage all-food waste (UNEP: 19%, data year 2022, report year 2024). A supporting household share of 60% is nested in the consumer-stage card. No sum or fruit-only/local inference is permitted.
- Four audience cards: consumers (available now, classifier link), orchard owners (planned dashboard demonstration), farmers (planned text/voice assistant demonstration), and buyers/distributors/retailers (planned information transparency). Planned cards contain benefits/status text, without inactive controls or previews.
- Quality illustrations show apple, banana, and guava as concepts with integration pending. No quality inference or grades are added in Phase 2. Existing classifier response values and result behavior are retained.
- SDG wording describes intended contribution, prioritizing SDG 12.3 and SDG 2, without measured savings or endorsement claims. Hero, footer, metadata, and classifier presentation remove outdated accuracy/model advertising and excluded capability claims.
- Retain the orchard theme, existing English/Urdu/Arabic localization, canonical classification/health data, endpoints, uploads, and camera behavior. No new dependencies, APIs, persistence, dashboard/chatbot functionality, or backend changes.
- Run the locale checker, TypeScript, lint, build, and browser checks in both themes at 390/768/1440 pixels; verify one h1, all anchors, sources/scopes, four audience statuses, and classifier regression flows.
- Commit `feat(phase-2): explain food loss and stakeholder value`, then stop for review before Phase 3.

## Phase 2 verification results - 17 October 2026

- Production build, TypeScript, and 514-message translation checks passed. ESLint reports zero errors and the same eight existing warnings.
- All 149 landing-page browser checks passed across English, Urdu, and Arabic, widths 390/768/1440, and both orchard themes. Checks cover section order, a single h1, localized status labels, source links, three concept strips, navigation, horizontal overflow, theme persistence, and language switching.
- Six classifier regression checks passed with controlled API responses: date identification/nutrition, existing same-origin routes and resized upload payloads, questionnaire guidance, fruit identity confidence, non-target rejection, and no browser exceptions.
- Five synthetic camera checks passed: localized permission denial in all three languages, image capture/classification, and released camera tracks. These checks do not establish real-camera compatibility or model accuracy.
- Core inference handlers, health calculations, image resizing, camera code, backend code, dependencies, and newsletter submission logic are unchanged. Native-language editorial review remains a content review task.
- Review reports, screenshots, and temporary browser scripts are stored locally under the workspace's ignored `.dev-runtime/phase2-review/` directory (scripts in `.dev-runtime/`). Phase 1's `.next` verification artifacts were transient and were cleared by the Phase 2 production build.

Phase 2 was accepted by the user request to implement combined Phases 3 and 4.

## Combined Phases 3 and 4 - approved implementation

The user approved combining these phases on a separate `/showcase` page. Deliver them together, commit `feat(phase-3): add orchard showcase and scripted demonstrations`, and stop for review before Phase 5.

- Own header with home, language, and theme controls; hash-addressable accessible dashboard/assistant/notifications tabs. Keep inactive panels mounted to preserve filters and completed conversations. No application data survives reload.
- Nine immutable sample batches: apple A/B/C 180/90/30 kg, banana 240/120/40 kg, guava 120/60/20 kg. Total 900 kg; grade totals 540/270/90 kg; three C-grade handling-review alerts. Every displayed quantity comes from the shared fixtures.
- Orchard dashboard: sample-grade disclaimer, derived summaries, fruit/grade filters, batch-ID search (to make empty results reachable), Clear Filters, labelled grade bars, responsive inventory, and accessible batch detail dialogs with an illustrative supply-chain journey.
- Farmer assistant: four scripted examples, unsupported-message guidance, two-second simulated voice listening, typing feedback, replay/reset, and cancellation when inactive. No microphone or external chatbot service. Stored message keys allow conversations to follow language changes.
- Notifications: paused initially, first popup after six seconds, subsequent popups six seconds apart, five-second lifetime, countdown and manual dismissal. Pause/tab exit/page hiding closes popups and clears timers; resume retains the next scenario but restarts a full countdown; Reset returns to the first scenario.
- Orchard-owner and farmer landing cards link to their demonstrations and accurately describe availability. Buyers retain information-only presentation. Quality-model assessment, dates-only detection, and deployment changes remain later work.
- Preserve existing classifier, health guidance, backend, dependencies, newsletter handling, and sibling frontend. No authentication, storage, trading, or logistics services are added.
- Verify translations, TypeScript, lint, build, fixture totals, filters and empty state, accessible details/tabs, scripted/voice interactions, notification lifecycle, three locales, two themes, and 390/768/1440 layouts. Regression-check classification and questionnaire guidance.

## Combined Phases 3 and 4 - verification results

- Production build, TypeScript, and 632-message translation checks passed. ESLint has zero errors and the same eight existing warnings; the new showcase components introduce no warnings.
- All 165 production-browser showcase checks passed: immutable fixture consistency, the three-language/two-theme/three-width layout matrix, filters/search/empty state, grade totals, alerts, keyboard-trapped dialogs and focus restoration, browser history and deep links, retained tab state, and reload reset.
- Scripted chat, unsupported messages, two-second simulated voice and scripted reply, replay/reset, tab/page hiding cancellation, and translation of completed conversations passed. No microphone access was requested.
- Controlled browser time verified six-second popup cadence, five-second dismissal, manual dismissal, sequence looping, pause/resume, reset, inactive tabs, hidden pages, and route unmount. Popup arrival does not move keyboard focus.
- Six existing classifier/questionnaire checks and five synthetic camera checks passed with controlled API responses. Real inference accuracy and real-camera hardware compatibility are outside these browser fixtures.
- No hydration, translation, or browser runtime errors occurred. The showcase made no classification, profile, or subscription requests. Existing application keepalive behavior is retained.
- Reports, verification scripts, reviewed drafts, and screenshots remain local under the workspace's ignored `.dev-runtime/` directory. Source review confirms backend routes, classifier handlers, camera code, health calculations, dependencies, and newsletter submission are unchanged.

Stop for review before Phase 5. Quality-model integration, dates-only live detection, and deployment readiness remain pending.

## Vercel readiness - prioritized delivery

The user requested deployment preparation before the remaining quality and live-detection phases. This prepares the current application for a new standalone repository and Vercel import; it does not deploy or create a remote repository.

- Removed the direct Windows-only SWC dependency, added Node 24.x and Vercel Next.js install/build configuration, and repaired cross-platform optional native lock records while preserving existing package versions. Public registry URLs use the official npm registry.
- Centralized server-only backend configuration. Vercel rejects missing/loopback settings; local development retains localhost fallback. Classification proxies bound multipart requests to 4,400,000 bytes and images to 4 MiB, forward Server-Timing, retain model/OOD responses, and report malformed/offline/timeout failures. Functions allow 60 seconds with a 55-second upstream deadline.
- Retained 224x224 JPEG resizing. Oversized fallback uploads are blocked before submission; platform HTML/text HTTP 413 responses receive localized recovery messages. New backend configuration/timeout/response errors are localized in English, Urdu, and Arabic.
- Removed frontend newsletter filesystem writes and direct webhook dispatch. The existing backend `/subscribe` contract (`status: ok`) is translated into frontend `success: true` only on actual acknowledgement. Durability remains a backend concern; no backend code is changed. Profile persistence stays disabled.
- Local subscriber files remain on disk but are removed from tracking and ignored, alongside local agent/build artifacts. The environment example is now tracked. A clean source ZIP supports a fresh repository without carrying older Git history containing local subscriber records.
- Deployment settings and repository-import steps are in `docs/vercel_deployment.md`. Set server-only `CLASSIFY_API_URL` for Vercel Preview and Production to the actual hosted HTTPS backend base URL, then deploy from root `.`.
- Clean Linux-target `npm ci` passed with actual Linux SWC and Tailwind native binaries installed in an isolated directory. A Linux runtime/build host is unavailable locally; the successful production build runs on Windows. Hosted Vercel acceptance and live hosted-backend checks remain for the user's deployment.

Quality results and dates-only continuous detection remain pending. Current public assets and source imports are self-contained; detector assets will be added with the later detector implementation.

### Vercel preparation verification

- Production build, TypeScript, and all 637 English/Urdu/Arabic messages pass. ESLint reports zero errors and seven existing warnings; removing the unused disabled-profile handler argument eliminated one old warning.
- An isolated Linux-target clean dependency install passes with Linux SWC, Tailwind Oxide, and Lightning CSS native packages; existing dependency versions remain unchanged.
- All 36 source route cases and 20 production HTTP cases pass, covering configuration, correct backend paths, multipart/image caps, OOD preservation, Server-Timing, upstream statuses, malformed responses, timeouts, subscription acknowledgement/failure, and disabled profile persistence.
- Ten browser upload cases pass for a real original image above 4 MiB resized to a 224x224 JPEG, blocked oversized originals after simulated resize failure, and localized platform HTML 413/503 recovery in all three languages. Verification includes reduced and normal motion; a rapid-failure animation queue was corrected so error recovery is not hidden behind a stale scanning panel.
- Six existing classifier/questionnaire browser checks and five synthetic camera checks pass. No live subscriber records were created during verification; a controlled backend supplied subscription responses.
- Temporary verification scripts/reports live in the workspace's ignored `.dev-runtime/`. The clean source archive contains the committed deployment source at ZIP root and excludes Git history, local subscriber records, environment secrets, caches, dependencies, and agent artifacts.

The application is ready to import as a new Vercel project after setting `CLASSIFY_API_URL`. Creating/pushing the new repository and checking the actual hosted deployment remain with the user as requested.

## Phase 6 delivery - 18 October 2026

- Reused the sibling detector, crop/classification controller, camera/ref pattern, model, runtime copier, and focused test harnesses. A later presentation follow-up moved the shared provider to the homepage and matched the sibling's desktop navigation-rail and fixed-camera-sidebar layout. The profile gate remains optional.
- Verified the existing model metadata: one `date` class at index 0, input `images [1,3,640,640]`, output `output0 [1,5,8400]`. Pinned the same ONNX browser runtime, version 1.20.1, and generate its required WASM/module pair during installation and builds. Existing dependency versions are preserved.
- Audited model alignment against `frontend/`: both browser detector files have SHA-256 `373CD54421441266B0384B1B2ADDDA79F2491071DD3E7108A7B8D335BEDD551E`, and both manual and live date requests target backend `/classify`. That route validates and loads MobileViT-S after the MobileNetV4 gate. Removed stale frontend-local ResNet50 progress text and unused historical accuracy translation keys; archived ResNet50 checkpoints remain inactive. The EfficientNet-B0 fruit gate and Apple/Banana/Guava classifier remain available only through the existing `/api/classify/fruits` path.
- Real target crops use the existing 224x224 resizer, size limits, and `/api/classify` proxy. No target means no automatic upload. Errors clear results without mock boxes or full-frame fallback. Identity confidence, nutrition, and optional health recommendations use the existing local presentation.
- Stop, category switching, hidden pages, and route exit release camera resources and invalidate pending results. The hook adds abortable model probing and cancellable animation-frame waiting; the reused controller rejects malformed variety types. Camera changes clear the old target before reconnecting.
- Source unit tests, translation checks (668 messages per locale), TypeScript, lint, and production build pass. Lint retains seven existing warnings and adds none from the live modules. Existing six classifier/questionnaire and five camera browser checks pass.
- A clean standalone `npm ci` and production build passed in an isolated source copy without local environment files or sibling source imports. Installation generated the required runtime pair; the lockfile retained all existing dependency versions. The initial offline install could not find a cached dependency, so the successful clean check used the official npm registry.
- Production-browser checks cover localized permission denial at all planned locale/width/theme combinations, no-camera and missing-model failures, late permission cancellation, repeated Start/Stop, page hiding, category switching, and route exit. Real ONNX/WASM inference on a canvas camera verifies blank-scene suppression, target classification/removal, non-date and HTML error recovery, camera selection, and Stop cleanup.
- All 18 live-result layout combinations pass across English/Urdu/Arabic, 390/768/1440 pixels, and light/dark themes, with matching video/canvas bounds and no horizontal overflow or browser errors. Language changes preserve the camera owner and translate the result. Resizing may invalidate old coordinates; checks wait for the new target to be confirmed. Missing WASM also produces an explicit error with no uploads and complete Stop cleanup. Earlier exact-text/resize test assumptions were corrected; no pipeline rewrite was required.
- A real local-backend smoke check passed: the existing date photo was detected in the browser, cropped/resized, sent through the actual proxy/backend, and displayed as Ajwa. This is an integration smoke check, not a model-accuracy claim. Verification uses synthetic camera streams; physical camera hardware and hosted Vercel behavior remain device/deployment acceptance checks.
- Review reports and screenshots remain in ignored `.dev-runtime/`; deployment and design notes explain the bundled model, generated runtime files, and current live behavior. Phase 5 quality-model work remains pending. Stop for review before further feature work or publishing.

## Persistent health-guide follow-up

- Manual date and fruit classification and dates-only live entry now require a browser-saved health profile. The existing questionnaire opens on an attempted action; Save resumes that action once, while Cancel, Escape, or backdrop dismissal cancels it. Removing a profile also stops live detection.
- A versioned `fruitelligence_health_profile` record preserves all five Yes/No/Not sure choices and the booleans used by recommendations. Editing prefills those choices; Remove Profile erases the browser record. Missing, corrupt, or inaccessible storage is treated as unset, and failed saves/removals show localized errors. The backend profile route remains disabled.
- Storage checks, English/Urdu/Arabic translation checks, TypeScript, lint, and the standalone production build passed. Lint reported seven pre-existing warnings and no errors. A headless Edge production-preview check confirmed popup cancellation, save/reload persistence, removal, live entry after Save, and exactly one date request after a gated Save; an existing profile allowed a fruit request without another popup. Physical-camera behavior remains a device acceptance check.

## Live capture transport follow-up - 18 October 2026

- Compared `frontend/` and `frontend-local/` camera input, detector, crop geometry,
  encoding, request adapters, proxies, controller timing, confirmation, and
  cancellation. The detailed comparison is in `phase_6_live_detection_plan.md`.
  Their capture helper and controller scheduling already match; local response
  validation and camera/detector cleanup remain stricter.
- Ported the reference live sending path: the native padded target crop is
  encoded once at JPEG quality 0.85 and uploaded directly to `/api/classify`.
  Removed the local live-only second JPEG decode, worker resize to 224x224, and
  quality-0.95 re-encode. The backend performs model-specific resizing. Manual
  image resizing, fruit classification, profiles, frontend source, and backend
  code are unchanged.
- Preserved local real-target-only capture, explicit detector errors, camera
  readiness, upload limits, one encode/request owner, abort signals, stale-result
  checks, and confirmation thresholds. Native crops can be larger than the old
  224x224 payload; the unchanged backend enforces its separate 2 MiB image limit.
- Both frontend controller baseline suites and the local detector suite passed.
  Extended the existing local controller harness to run the actual panel capture
  and request adapters against a recording canvas: checked native crop dimensions
  and coordinates, exactly one 0.85 JPEG encode, original Blob upload, multipart
  filename/endpoint, abort signal, timing header, readiness/failure/no-target
  guards, empty/oversized rejection, and the exact client size boundary.
- The extended live-classification suite, health-profile storage suite,
  TypeScript, translation checks (675 messages per locale), lint, and production
  build passed. Lint retains seven existing warnings and has no errors. The
  sandbox initially prevented SWC native-cache access; the same production build
  passed with normal user-cache access, without dependency/configuration changes.
- This verification does not measure hardware/hosted latency or model accuracy.
  No physical-camera or new browser/deployment smoke check was performed for this
  follow-up. Stop for review before further feature work or publishing.

## Bounding-box display follow-up - 18 October 2026

- Compared both detector files, settings, display-coordinate mapping, and panel
  renderers. SHA-256 and the one-date-class ONNX contract match; decoding and
  filtering already use the sibling logic. A drawing-code port alone cannot
  improve the detector's precision on unrelated objects.
- Ported the sibling's separate chip drawing, solid rectangle rendering, and
  synchronous per-target label override map. Retained local translations and
  left-origin image coordinates in RTL pages. Accepted labels and clearing no
  longer wait for a React state-render/effect cycle.
- Addressed the user's wrong-object symptom with an additional local display
  rule: detection candidates remain available for crop classification, but no
  green box is shown until the existing controller accepts the classification.
  Target loss/replacement, rejection, malformed responses, network errors, and
  timeouts clear the overlay. Later detector frames and weak unconfirmed
  responses cannot restore it; an accepted response can. The first box therefore
  waits for backend verification and the existing confirmation criteria.
- Retained the detector weights, thresholds, stable-frame/linger settings,
  native single-JPEG capture, controller scheduling/cancellation, and manual
  classifier behavior. No reference-frontend or backend code was changed.
- Focused tests cover solid pixel-space rectangles and chip padding, synchronous
  per-target labels, left-origin canvas text in RTL, initially hidden candidates,
  rejection/target-clear suppression, weak-response suppression, and accepted
  recovery, in addition to the existing capture/controller regressions.
  The detector baseline suite, extended live suite, TypeScript, 675-message
  translation checks, lint, and production build passed. Lint retains seven
  existing warnings with no errors. The production build used normal user-cache
  access because of the known sandbox SWC cache permission restriction.
- A production-browser check with a synthetic camera, real browser ONNX/WASM
  detection, and controlled classification responses confirmed blank-scene zero
  uploads, an accepted labelled box, and exact video/canvas bounds and backing
  sizes at 1440 and 1100 pixels. A backend `is_date=false` response cleared all
  nontransparent overlay pixels and showed retry guidance. The reference-style
  resize handler can briefly redraw old display coordinates until the next
  inference; this existing shared behavior was not redesigned in this follow-up.
- Browser recovery and the separate Urdu smoke run timed out and remain
  unverified; the first recovery probe used expensive per-frame pixel readback.
  Deterministic recovery and left-origin canvas tests pass, but they do not
  replace those browser checks. Reports are in ignored
  `.dev-runtime/box-browser-summary.json` and `box-browser-report.json` in the
  parent workspace. The temporary test server was stopped. Physical-camera,
  hosted inference, and false-positive rates remain unmeasured. Stop for review
  before further feature work or publishing.

## Reference live-path restoration - 19 October 2026

A physical-camera review showed dates in view but no bounding box. The previous
local-only rule hid detector candidates until the backend accepted a variety;
it made a detector/verification disagreement appear to be missing detection.
The panel now follows the working `frontend/` sequence: stable detector boxes
draw immediately, an accepted variety changes the chip label, and detector
target loss clears the box. Rejected classification clears the variety while
the detector candidate remains visible. The reference's dashed fallback box
and full-frame fallback classification are also restored for detector failure.
The local layout, translations, camera lifecycle, and upload size limit remain
integration-specific; the detector ONNX file, model decoding, crop geometry,
and controller scheduling already matched the reference.

The focused live-classification regression passed before the request to stop
tests and builds. A production build was started and immediately cancelled
when the user asked that no test builds be run. Physical-camera behavior after
this change awaits the user's review.

## Phase 8 ecosystem vision - 19 October 2026

- Added `/ecosystem` as a dedicated English, Urdu, and Arabic page with localized metadata, orchard theme support, RTL layouts, consumer and grower journeys, the direct connection proposition, revenue categories, and optional future extensions. The page links to the working classifier and existing grower showcase. Its workflow notice distinguishes planned storefronts, POS, and connected supply-chain operations from current product capabilities.
- Added the Ecosystem route to homepage desktop and mobile navigation, the live-demo rail, and the footer. Navigation handles page routes separately from homepage section anchors.
- Translation checks passed for 775 messages in each locale. ESLint passed with seven existing warnings and no errors. The production build passed and generated `/ecosystem`.
- A production-browser review passed 28 checks across English, Urdu, and Arabic; 390, 768, and 1440-pixel page layouts in light and dark themes; homepage navigation at 390, 1280, and 1440 pixels; the live rail; links; theme and language controls; semantic headings and lists; and horizontal overflow. No browser page errors were observed. The review used controlled camera denial and did not exercise a real camera or hosted deployment. Screenshots and its report are in the parent workspace's ignored `.dev-runtime/ecosystem-review/` directory.
- The earlier supervisor guidance-line changes in `AboutUs.tsx` and the catalogs remain separate from this phase's commit. Stop for review before further feature work or publishing.
