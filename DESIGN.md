# Fruitelligence — Design System & Build Log

## Vercel preparation (prioritized before remaining model work)

The standalone frontend now declares Node 24.x and Next.js Vercel build/install settings. Native packages are optional and cross-platform; the lockfile preserves existing application versions. Runtime calls remain same-origin through bounded backend proxies. Upload resizing and failure states support the function payload limit in all three languages. Newsletter submission forwards to the existing backend without writing frontend files, and profile persistence remains disabled.

The tracked environment example and `docs/vercel_deployment.md` explain a new repository-root deployment. Local subscriber records and agent/build artifacts are excluded from the clean source export. A rapid classifier-failure transition now reveals recovery messages immediately. Build, 637-message translation checks, clean Linux-target installation, API/HTTP forwarding tests, and upload regression checks pass. No UI theme or showcase behavior changes in this delivery; quality assessment and continuous date detection remain future work.


## NIC Hyderabad - combined Phases 3 and 4 (17 October 2026)

The separate `/showcase` experience is implemented using the existing orchard tokens, fonts, and components. A sticky header keeps the sample-data label, home link, language selector, and theme toggle visible. Hash-addressable accessible tabs preserve in-session filters and conversations, with fresh sample state after reload.

- Orchard owners receive inventory summaries, linked fruit/grade filters and batch-ID search, labelled grade bars, handling-review alerts, responsive inventory, and accessible batch dialogs with an illustrative five-stage journey.
- Nine immutable batches share 900 kg across apple, banana, and guava; all chatbot and notification quantities reference those same records. Project grades are explicitly sample values, separate from live model output.
- Farmers receive four scripted conversations, unsupported-message guidance, a two-second simulated voice interaction, replay/reset, and cancellation when inactive. No microphone or chatbot service is used.
- Notifications start paused, appear every six seconds during playback, close after five seconds, repeat scenarios, and clear timers on pause, tab exit, page hiding, or unmount.
- English/Urdu/Arabic, RTL tabs, persistent light/dark preferences, and localized numbers/dates are retained. The existing classifier and backend remain unchanged.
- Build, TypeScript, 632-message catalog checks, 165 showcase browser checks, six classifier regressions, and five synthetic camera checks pass. Lint has zero errors and eight existing warnings.

This delivery combines the original Phase 3 and Phase 4 by explicit user request. Review before Phase 5; quality-results integration, live detection, and deployment readiness remain separate work.


## NIC Hyderabad - Phase 2 (17 October 2026)

Implemented and verified: food-loss narrative, sourced evidence, four stakeholder benefit cards, and explicit working/planned capability labels. Existing orchard tokens, fonts, theme controls, and classifier behavior are retained. All new copy is localized in English, Urdu, and Arabic. Later dashboards, chat/voice, notifications, grading, and live detection remain separate phases. Build, TypeScript, 514-message localization, 149 landing-page browser checks, six classifier regression checks, and five synthetic camera checks passed; lint has zero errors and eight existing warnings. Phase 2 awaits review.


## NIC Hyderabad — Phase 1 (17 October 2026)

Theme and localization implementation is complete and verified.

- Main navigation now exposes persistent light/dark mode and English/Urdu/Arabic selection. Existing section anchors are retained and corrected to the current page.
- Orchard colors, assets, and layout remain the foundation. Semantic surfaces replace fixed light cards; light accent text uses `#9a5b12` for contrast without changing decorative orange.
- Locale-aware typography uses Noto Nastaliq Urdu and Noto Naskh Arabic alongside the existing English fonts. RTL layouts use logical alignment and spacing.
- All existing public sections, the internal styleguide, classifier results, questionnaire, camera states, validation, and recommendation displays use translation catalogs. Canonical model labels and health/profile data values stay unchanged.
- `npm run i18n:check` verifies catalog structure, ICU messages, and placeholder consistency.
- Build, TypeScript, lint (zero errors; eight existing warnings), 474-message locale checks, 35 browser scenarios, and five synthetic camera checks passed.
- The health questionnaire now portals above the page with keyboard focus management and scroll locking, avoiding clipping by the classifier stage.
- Localized 404 and recoverable error screens share the same theme and language setup.
- Follow-on scope and verification instructions are recorded in `docs/nic_hyderabad_implementation_plan.md`. Later phases remain pending review.

Status: **Step 1 (Foundation) complete** — 2026-09-28

## 1. Tokens (single source of truth: `src/theme/tokens.css`)

Themes switch via `data-theme` on `<html>`; default is `orchard`.

| Token | orchard (light) | orchard-dark | Tailwind utility |
|---|---|---|---|
| background | #FAF7F0 | #121A14 | `bg-background-light` |
| surface | #FFFFFF | #1A251D | `bg-surface` |
| surface-muted | #F1EDE2 | #223026 | `bg-background-alt` |
| foreground | #1F2A1F | #EEF3E8 | `text-foreground` |
| muted-foreground | #5F6B5C | #A9B8A4 | `text-foreground-muted` |
| primary | #2F7D4F | #5CB97F | `bg-primary`, `text-primary` |
| primary-foreground | #FFFFFF | #0F1712 | `text-on-primary` |
| secondary | #E4EFD9 | #24352A | `bg-secondary` |
| accent | #F29F3D | #F5AE5A | `bg-accent`, `text-accent` |
| border | #E3DDCB | #2C3B2F | `border-border` |
| destructive | #B5443A | #E07A6E | `bg-destructive` |
| success | #3F9B5B | #5CB97F | `bg-success` |
| fresh / ripening / near-spoilage / rotten | #3F9B5B / #E9B824 / #E9803A / #B5443A | same (legibility-adjusted) | `bg-fresh`, `bg-ripening`, `bg-near-spoilage`, `bg-rotten` |

- Fonts: `font-display` (Playfair Display), `font-body` (Plus Jakarta Sans) via `next/font`.
- Radii: sm 6, md 12, lg 16, xl 24, 2xl 32.
- Shadows: xs…xl + glow variants (token-mapped in `tokens.css`).
- Implementation note: Tailwind v4 `@theme inline` maps utilities to the
  `--orchard-*` runtime variables so theme switching needs no rebuild.
  Plain CSS in `globals.css` references `--orchard-*` directly (the `inline`
  map does not emit runtime `--color-*` vars).

## 2. Components built (`src/components/ui/`)

| Component | Variants / props | Notes |
|---|---|---|
| `Button` | primary, secondary, outline, ghost, destructive; sm/md/lg; `loading`, `iconLeft/Right`, `fullWidth` | framer-motion hover lift + press scale; spinner on load |
| `Card` | surface, muted, glass, dark; `hover`, `padded` | + `CardHeader/Title/Description/Content/Footer` |
| `Badge` | default, outline, solid, success, destructive, warning, local, imported, **fresh, ripening, near-spoilage, rotten** (auto icons); `dot` | freshness icons from lucide |
| `ProgressBar` | primary, accent, success, destructive, warning; animated fill | 0.8 s ease-out; reduced-motion → instant |
| `Skeleton` | `height`, `width`, `rounded` | pulse placeholder |
| `Input` | sm/md/lg; `label`, `description`, `error`, `icon` | full a11y wiring (aria-describedby, aria-invalid) |

Shared helpers: `src/lib/utils.ts` (`cn` = clsx + tailwind-merge),
`src/lib/motion.ts` (fadeUp, stagger, scaleIn, barFill variants, hoverLift,
pressScale — all reduced-motion aware).

Theme plumbing: `components/layout/ThemeProvider.tsx` (context + localStorage
persistence), `components/layout/ThemeToggle.tsx` (sun/moon).

## 3. Screens completed

- [`/styleguide`](src/app/styleguide/page.tsx) — token swatches, typography
  scale, all Button/Badge/ProgressBar/Input/Card/Skeleton states, live theme
  toggle. `noindex` in metadata (internal reference).

## 4. Unchanged (per project rules)

- `src/app/api/*` (classify, profile, subscribe, keepalive) — untouched
- `src/lib/healthRecommendations.ts`, `src/lib/resizeForInference.ts` — untouched
- `SURVEY_VARIETIES` + `NUTRITION_DATA` in `AIClassifierDemo.tsx` — untouched
- `data/subscribers.json` format — untouched

## 5. Changed vs. before

- `globals.css` — `@theme` block moved to `tokens.css`; base classes now
  reference `--orchard-*` variables
- `layout.tsx` — `ThemeProvider` wrapper, `data-theme="orchard"` on `<html>`,
  metadata updated to the broader fruit-classification positioning
- `Container.tsx` — max width 1200 px (was `max-w-7xl`)
- `package.json` — added `clsx`, `tailwind-merge` (dep approved in .clinerules)
- `next.config.ts`, `tsconfig.json`, all API routes — untouched

## 6. Build log

| Date | Build | Result |
|---|---|---|
| 2026-09-28 | `next build` (foundation + styleguide) | ✅ Exit 0 |
| 2026-09-28 | `next build` (Phase A — assets integration) | ✅ Exit 0 — TypeScript clean, 5 routes |
| 2026-09-28 | `next build` (Phase A — step 2 Classifier Stage) | ✅ Exit 0 — TypeScript clean |

---

## 7. Phase A — Hero Image Integration

### Image → Section Mapping

| Filename | Role / Key | Section |
|---|---|---|
| `Fresh_fruits_arranged_with_leaves.webp` | **hero-cluster** | `HeroSection` — main visual (priority) |
| `A_single_whole_apple_with.webp` | **fruit-apple** (depth 1) | `HeroSection` / `ClassifierStage` — floating layer |
| `Single_Date.webp` | **fruit-date** (depth 1) | `HeroSection` / `ClassifierStage` — floating layer |
| `A_single_banana.webp` | **fruit-banana** (depth 2) | `HeroSection` / `ClassifierStage` — floating layer |
| `Guava_with_leaves.webp` | **fruit-guava** (depth 3) | `HeroSection` / `ClassifierStage` — floating layer (hidden on mobile) |
| `Seamless_soft_organic_blob_shapes.webp` | **bg-organic** | `HeroSection` + `ProblemStatement` + `ClassifierStage` — low-opacity bg |
| `A_curved_branch_with_five.webp` | **leaf-branch** | Section dividers / corner accents in `ProblemStatement`, `FutureScope`, `ImpactSection`, `ClassifierStage` |
| `Four_views_of_the_same_apple.webp` | **freshness-strip-apple** | `FutureScope` — freshness grid |
| `Four_views_of_the_same_banana.webp` | **freshness-strip-banana** | `FutureScope` — freshness grid |
| `Four_views_of_the_same_date.webp` | **freshness-strip-date** | `FutureScope` — freshness grid |
| `Four_views_of_the_same_guava.webp` | **freshness-strip-guava** | `FutureScope` — freshness grid |
| `A_rustic_wooden_crate_filled.webp` | **crate** | `FutureScope` — marketplace teaser |
| `A_ceramic_bowl_of_sliced_fruits.webp` | **health-bowl** | `ProblemStatement` / `ClassifierStage` — beside health text |
| `A_small_round_globe_made.webp` | **impact-globe** | `ImpactSection` — SDG section |

All files copied from `src/assets/hero/` → `public/assets/hero/` (Next.js public root).

### data-* Semantic Hooks (Phase B animation targets)

| Attribute | Element(s) | Purpose |
|---|---|---|
| `data-hero` | `<section id="hero">`, `<img>` hero-cluster | GSAP/Framer entry target for hero reveal |
| `data-depth="1/2/3"` | Floating fruit `<img>` layers | Parallax depth multiplier |
| `data-float` | All floating fruit decorative images | Trigger floating idle animation |
| `data-sway` | Leaf-branch `<img>` elements | Trigger gentle sway animation |
| `data-reveal` | Text blocks, cards, strip items | Scroll-triggered fade-up reveal |
| `data-stage` | `<section id="classifier">` and internal div | Root element for the stage animation |
| `data-orbit` | Wrapper of floating fruits | GSAP will own this layer |
| `data-scan` | `<ScanFrame>` scan line | GSAP laser animation target |
| `data-ring` | `<ScanFrame>` ring | GSAP glow pulse target |
| `data-parallax`| `<ClassifierStage>` background | Background parallax effect target |
| `data-status` | Stage root `div` | Dynamically derived from `useStageStatus` |

### New files added

| File | Purpose |
|---|---|
| `src/components/ui/Asset.tsx` | Reusable image primitive (CLS-safe, a11y, priority/lazy) |
| `src/components/sections/HeroSection.tsx` | Landing hero with cluster + floaters |
| `src/components/sections/FutureScope.tsx` | Freshness strip + crate marketplace teaser |
| `src/components/sections/ImpactSection.tsx` | SDG globe + 5 SDG cards |
| `src/hooks/useStageStatus.ts` | Thin hook deriving stage status from classifier state |
| `src/components/stage/ScanFrame.tsx` | SVG/CSS corner brackets and scan line overlay |
| `src/components/stage/ClassifierStage.tsx` | Visual centerpiece shell wrapping the classifier |

### Modified files

| File | Change |
|---|---|
| `src/components/sections/ProblemStatement.tsx` | Added health-bowl image, bg-organic, leaf-branch accent |
| `src/components/layout/SectionWrapper.tsx` | Spread `HTMLAttributes` to support `data-*` pass-through |
| `src/app/page.tsx` | Wired `HeroSection`, `FutureScope`, `ImpactSection`, and `ClassifierStage` into page |
| `src/components/ui/index.ts` | Exported `Asset` + `AssetProps` |
| `src/theme/tokens.css` | Added `--asset-drop-shadow` token |
| `src/app/globals.css` | Added `.asset-shadow` utility + dark-theme override |
| `src/components/sections/AIClassifierDemo.tsx` | Wired `useStageStatus` to inject `data-status`, changed root `SectionWrapper` to a `div` |

### Floater visibility at breakpoints

| Breakpoint | Floaters visible |
|---|---|
| 390 px (mobile) | 3 — apple, date, banana |
| 768 px (tablet) | 4 — + guava (sm:block) |
| 1440 px (desktop) | 4 — positions spread wider via lg: classes |

---

## 8. Phase B — Animations

### Animation Library Ownership

| Element | Library | Notes |
|---|---|---|
| Floating fruits (`[data-float]`, `[data-orbit]`, `[data-depth]`) | GSAP | Ambient loops + state reactions + mouse parallax |
| Leaves (`[data-sway]`) | GSAP | Gentle rotation loop |
| Scan overlays (`[data-scan]`, `[data-ring]`) | GSAP | Laser sweep + glow pulse |
| Background (`[data-parallax]`) | GSAP | Scroll-linked scrub + slow scale loop |
| Dropzone Card, Image Preview, Result Panel | Framer Motion | Structural `AnimatePresence` + `motion.div` transitions |
| Profile cards, Buttons, Page Reveals | Framer Motion | Hover lifts, staggers, and fade ups |

### Status-to-Motion Table

| Status | Motion |
|---|---|
| `idle` | Ambient loops (float, orbit, sway, ring pulse). |
| `dragover` | Fruits lean toward dropzone, ring brightens and scales up. |
| `preview` | Ambient loops continue. |
| `scanning` | Time scale 2.5x, `[data-scan]` sweeps, `[data-orbit]` tightens, `[data-ring]` rotates. |
| `result` | Fruits burst outward (scale/y spring) then settle. |
| `lowconf` | Time scale 0.5x, ring switches to warning token. |
| `error` | Loops pause, fruits settle downward, card shakes. |

### GSAP Loop Rules

1. **Reduced Motion:** If `(prefers-reduced-motion: reduce)` matches, no loops or parallax execute.
2. **Viewport Optimization:** All ambient loops are paused when `ClassifierStage` is scrolled out of view (`ScrollTrigger.onToggle`), and resume when visible.
3. **No overlapping:** GSAP exclusively animates decorative layers and specific hooks (never DOM structures owned by Framer Motion). Framer exclusively handles UI structure and entrance variants.
4. **Desktop Only:** Mouse parallax (`data-depth` with `gsap.quickTo`) and some heavy animations only execute if `(min-width: 768px)` matches.

### Phase 6: dates-only live detection

The homepage reuses the sibling application's desktop live layout: a compact 80px navigation rail, a fixed 480px camera sidebar that grows to 540px at 1280px, and the page in the remaining space. Logical start/end placement mirrors the layout for Urdu and Arabic without mirroring camera pixels. Live entry is available from 1024px; smaller viewports retain normal classification and resizing below that threshold exits live mode. Profile questions remain optional. Live results stay separate from manual uploads and reuse the nutrition and recommendation components, with identity confidence labelled separately from quality grading.

The detector hook, crop geometry, classification controller, camera/ref pattern, and model are ported from `frontend/`. The verified model has one class (`date`, index 0), input `images [1,3,640,640]`, and output `output0 [1,5,8400]`. The existing filtering, continuity, and confirmation settings are retained. Real boxes alone are drawn; detector failures show localized errors without simulated overlays or full-scene fallback classification.

Live crops pass through the existing 224x224 JPEG resizer and upload limits before `/api/classify`. The browser ONNX runtime is pinned to 1.20.1; install/build preparation generates its matching local WASM/module assets. Stop, hidden pages, route exits, and category changes release the live camera and invalidate pending results. Camera selection clears the previous target before opening the new stream. The existing stage scanning status pauses decorative loops while live mode is active. English/Urdu/Arabic controls follow normal text direction; canvas coordinates follow the camera image.

## Combined NIC and FYP application (2 December 2026)

The NIC orchard system is the visual authority across the FYP application. The public homepage, `/showcase`, and `/ecosystem` use the NIC presentation and its English, Urdu, and Arabic catalogs. Authentication, account, error, and protected administration surfaces inherit the same runtime light/dark tokens; operational admin copy remains English.

The FYP application remains the functional authority for classifiers, dates-only live detection, consented collection, accounts, Neon administration, and the model workbench. Public showcase dashboards and assistants remain labelled sample experiences. Public navigation exposes account or administrator access without weakening protected route behavior.
