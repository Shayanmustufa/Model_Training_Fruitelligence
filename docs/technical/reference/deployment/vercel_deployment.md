> **Reference copy, 2026-11-08.** The [original in the independent pitching repository](../../../../frontend-local/docs/vercel_deployment.md) is authoritative. Links are rebased for this catalogue; refresh explicitly when the original changes.

# Deploy frontend-local from a new repository

This application deploys independently as a Next.js project. Its code, translations, worker, and public assets are contained in this directory. Python variety inference remains on the existing hosted backend. The dashboard, assistant, voice interaction, and notifications remain sample demonstrations. Dates-only live detection runs in the browser using the bundled ONNX model, then submits detected crops to the existing date classifier.

## Prepare the new repository

Use the clean source ZIP supplied with this delivery, rather than pushing this directory's existing Git history. Earlier commits contain local subscriber records; removing those files from the latest commit does not remove them from history. The ZIP contains current tracked source without that history, local environment files, subscriber records, node_modules, caches, or local agent artifacts. Local subscriber files remain on your machine.

Extract the ZIP into an empty directory. `package.json`, `package-lock.json`, `vercel.json`, `src`, and `public` must be at its root, without an extra `frontend-local` wrapper. Create your empty GitHub repository, then run from the extracted directory, replacing the example remote:

```powershell
git init -b main
git add .
git commit -m "Initial Fruitelligence showcase"
git remote add origin https://github.com/YOUR-ACCOUNT/YOUR-NEW-REPO.git
git push -u origin main
```

Never copy `.git`, `.env.local`, `data/subscribers.*`, or local build artifacts into the new repository. `.env.local.example` is a safe, tracked reference.

For subsequent deliveries such as Phase 6, publish a fresh snapshot of the current source. The original deployment ZIP predates live detection; reusing that older archive will omit the detector modules and model. Keep `public/models/date-detector.onnx` in the source snapshot; `public/ort/` is regenerated during installation/build.

## Import into Vercel

Import the new GitHub repository and use these settings:

| Setting | Value |
|---|---|
| Framework | Next.js |
| Root Directory | Repository root (`.`) |
| Node.js | 24.x (also set by package.json) |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | Next.js default; do not override |

The checked-in Vercel configuration supplies the framework and commands. Keep Next.js server support enabled; this application uses route handlers and is not a static export. Native compiler packages are optional dependencies selected for Vercel's Linux environment.

Before deploying, add this **server-only** variable in Vercel Project Settings > Environment Variables for both **Preview** and **Production**:

```text
CLASSIFY_API_URL=https://YOUR-HOSTED-BACKEND
```

Use the backend's actual HTTPS base URL, without `/classify`, query parameters, credentials, or a trailing endpoint. Localhost points at the Vercel function itself, not your development machine, and is rejected on Vercel. Redeploy after changing environment variables. No `NEXT_PUBLIC_CLASSIFY_API_URL`, Python command, backend classifier weights, database, or chatbot key is required by this frontend. The browser detector model is already included in `public/models/`.

## Runtime behavior

- Browser requests remain same-origin: `/api/classify` forwards to backend `/classify`, and `/api/classify/fruits` forwards to `/classify/fruits`. The server-only backend URL is not embedded in browser code. Browser-to-backend CORS changes are unnecessary for these server-to-server calls.
- Fruit uploads retain the existing backend EfficientNet-B0 non-fruit gate. Accepted images use the backend's nine-class EfficientNetV2-B0 ONNX model for separate fruit identity and A grade/B grade/Rotten quality results. Deploy the backend model and class-name file before publishing this frontend change; see `docs/fruit_quality_integration.md`.
- Classification functions allow 60 seconds, with a 55-second upstream timeout covering response-body reading. Failures receive configuration, timeout, offline, or invalid-response messages. A backend cold start can exceed this deadline; wait for its health endpoint to become ready and retry.
- Manual images resize to 224 by 224 JPEG before inference. Live images use the native padded target crop encoded once at JPEG quality 0.85, matching `frontend/`. The client rejects uploads above 4 MiB; proxies cap total multipart requests at 4,400,000 bytes, below Vercel's 4.5 MB limit. The unchanged backend independently caps images at 2 MiB. Large manual originals remain usable if resizing succeeds. Platform-generated non-JSON 413 responses receive a localized recovery message.
- `/api/subscribe` validates and forwards email to backend `/subscribe`, translating its `status: "ok"` response into the existing frontend `success: true` response. It performs no frontend filesystem writes and reports failed or malformed backend responses as failures.
- Subscriber storage durability remains the backend's responsibility. The existing backend writes local files; deploying this frontend does not make storage durable. Optional Google Sheets configuration belongs on the backend, not Vercel.
- Health profiles are saved only in the visitor's browser under `fruitelligence_health_profile`. Manual date/fruit classification and dates-only live detection require a saved profile. Visitors can edit or remove it in the questionnaire; no profile data is sent to the backend. Showcase state resets on reload; theme and language preferences retain their normal behavior.
- Camera capture and live detection require HTTPS and browser permission. Vercel provides HTTPS. From 1024px, Dates mode opens a fixed camera sidebar and compact navigation rail; smaller viewports retain normal classification. Stop, resizing below the threshold, category changes, page hiding, and leaving the page end the live session. As in the reference frontend, detector failure displays a dashed fallback box and classifies the full camera frame while the error status is shown.
- The pinned `onnxruntime-web@1.20.1` runs single-thread WASM. Installation and production builds run `scripts/copy-ort.mjs`, generating the matching `.mjs`/`.wasm` pair in ignored `public/ort/`; missing source runtime files fail preparation. `/models/date-detector.onnx` is committed. No sibling directory or CDN is needed.
- Live classification sends the crop JPEG directly through `/api/classify`, without a second browser resize or JPEG encode. The backend performs the model-specific resizing. Its reused controller has a ten-second client request timeout and sequential retries; a backend cold start can therefore show retry guidance sooner than the proxy's 55-second upstream deadline. Client abort does not guarantee cancellation of backend inference already running.
- Live bounding boxes use the reference frontend's solid rectangle and label-chip rendering. Stable detector candidates appear immediately with a generic localized date label, and accepted classification updates it to the variety. Target loss clears the box. Rejection clears the variety result while the detector candidate remains visible. Detector weights and thresholds are unchanged.

## Verification

For a local clean install and production preview:

```powershell
npm ci
Copy-Item .env.local.example .env.local
# Set CLASSIFY_API_URL to the backend you want to verify.
npm run i18n:check
npx tsc --noEmit
npm run lint
npm run build
npm start
```

On the deployed URL, open `/` and `/showcase`; check all three languages, RTL, both themes, images, and uploads. Classify a date and supported fruit through the browser's `/api/...` requests. Confirm non-target rejection and backend-failure recovery. Verify `/api/keepalive` reports the backend alive. Check newsletter behavior only with an email you intend to submit.

For live mode, verify `/models/date-detector.onnx` and the generated `/ort/` assets load from the deployed origin. Allow camera access, hold a date in view, check box alignment and the returned variety, switch cameras, and Stop repeatedly. Confirm no-target scenes send no automatic classification requests and hiding/leaving the page releases the camera. Physical-camera accuracy and hosted latency need review on the actual device and deployment.

Inspect Vercel function logs for backend connection problems. Hosted endpoint behavior and deployment acceptance must be checked after you create and deploy the repository; local tests cannot establish that future hosted state.

Official references: [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs), [environment variables](https://vercel.com/docs/environment-variables), [Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions), and [function limits](https://vercel.com/docs/functions/limitations).
