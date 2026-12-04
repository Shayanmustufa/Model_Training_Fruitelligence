# Fruitelligence FYP – Repository Agent Guide

> Source of truth for all coding agents working in this repo.
> Keep this file up-to-date when ports, env vars, or start commands change.

---

## Project Layout

```text
Fruitelligence FYP/
├── frontend/          # Academic FYP frontend (Next.js 16 / React 19)
├── backend/           # FYP FastAPI API, active date/gate/fruit models
├── docs/              # Categorized documents; start with docs/INDEX.md
├── research/          # Reference models and visualization generators/outputs
├── archive/           # Preserved prototypes, launchers, UI experiments, automation
├── dev.ps1            # Launch FYP frontend and backend, hidden/tracked
├── stop-dev.ps1       # Stop only process trees managed by dev.ps1
└── DECISIONS.md       # Structural decision log
```

---

## Agent Rules

- **Directory guide**: [docs/INDEX.md](docs/INDEX.md). Keep application-specific code, scripts, and runtime assets inside their application. Archived launchers are historical only.
- **Sibling projects**: The pitching frontend and its backend are in `../Fruitelligence pitching/`. The dates-only exhibition project is in `../Fruitelligence Date exhibition plan/`.
- **Stack**: Next.js 16, React 19, Tailwind CSS v4, Framer Motion, Lucide. Frontend lives in `/frontend`.
- **Source of truth**: `docs/fyp/plans/mom_1_1_frontend_plan.md`. Work **one phase at a time**, in order.
- After each phase: run `npm run build` inside `/frontend`, fix errors, then commit
  `feat(phase-N): ...` and stop for review.
- Do **not** edit the README. Do **not** touch backend code.
- Existing classifier flow must behave identically when Live Demo is off.
- No hardcoded user-facing strings after Phase 6 (use `next-intl` keys).

---

## Run Commands

### Quick start (recommended)

```powershell
# From repo root — starts the FYP frontend on 3000 and backend on 8000
.\dev.ps1

# If PowerShell ExecutionPolicy blocks it:
powershell -ExecutionPolicy Bypass -File .\dev.ps1

# Select custom ports when needed
.\dev.ps1 -FrontendPort 3100 -BackendPort 8100
```

### Stop both servers

```powershell
.\stop-dev.ps1
```

The launcher starts the academic FYP application in `frontend/` and this project's backend.
The pitching application's approved implementation plan stays in its sibling project.

Services run in hidden background processes. Logs and process ownership records
live in the git-ignored `.dev-runtime/` directory. Startup waits for readiness;
repeating the start command reuses matching managed services. The stop script
stops only tracked process trees, rather than killing arbitrary port owners.

For local review, `dev.ps1` sets `CLASSIFY_API_URL` in the frontend child process
to the local backend URL. Existing environment files are not overwritten. Optional
`-FrontendPort` and `-BackendPort` arguments select different ports.

---

### Backend — FastAPI (Uvicorn)

| Item | Value |
|------|-------|
| Directory | `backend/api_server/` |
| Entry point | `main.py` (FastAPI `app` object) |
| Runtime | System Python 3.13 — no venv/conda needed |
| Port | **8000** |
| Start command | `python -m uvicorn main:app --reload --port 8000` |
| Env vars required | None for local dev (models are loaded from local paths) |
| Optional Render env vars | `GDRIVE_MODEL_ID`, `GDRIVE_GATE_ONNX_ID`, `MODEL_CACHE_DIR`, `DATE_IMAGE_SIZE`, `DATE_NORMALIZATION` |

**Manual start:**

```powershell
cd backend\api_server
python -m uvicorn main:app --reload --port 8000
```

**Health-check URLs:**

| URL | Purpose |
|-----|---------|
| `http://localhost:8000/health` | Liveness check (returns `{"status":"ok"}`) |
| `http://localhost:8000/docs` | Interactive Swagger UI |
| `http://localhost:8000/redoc` | ReDoc API reference |
| `http://localhost:8000/classify` | POST — date variety classifier (MobileViT-S Fold 4 Stage 2) |
| `http://localhost:8000/classify/fruits` | POST — fruit classifier (EfficientNet-B0) |

> Date weights: `backend/Classifier/mobilevit_fold4_stage2_best.pth` are committed to Git. `MODEL_PATH` overrides this path; `GDRIVE_MODEL_ID` is an optional fallback if local weights are unavailable.
> Render root directory: `backend`; build: `pip install -r api_server/requirements.txt`; start: `uvicorn main:app --app-dir api_server --host 0.0.0.0 --port $PORT --workers 1`.
>
> Optional date classifier preprocessing: `DATE_IMAGE_SIZE` defaults to `224` (integer, 32-1024); `DATE_NORMALIZATION` defaults to `imagenet` (`imagenet` or `none`). These affect only date classification; date gate and fruit models retain 224x224 ImageNet preprocessing. Confirm settings against training before changing them.
>
> `/classify` includes `Server-Timing` metrics `preprocess`, `gate`, and `classify` in milliseconds; the Next.js `/api/classify` proxy forwards this header. Skipped inference stages report zero.
>
> Model files are loaded from local disk on first startup; expect ~5-10 s before
> the first request. The backend logs `Application startup complete.` when ready.

---

### Frontend — Next.js 16

| Item | Value |
|------|-------|
| Directory | `frontend/` |
| Port | **3000** |
| Start command | `npm run dev` (uses `--webpack` flag, see `package.json`) |
| Env file | `frontend/.env.local` (copy from `frontend/.env.local.example`) |

**Manual start:**

```powershell
cd frontend
npm run dev
```

**Required env file — `frontend/.env.local`:**

| Variable | Default / Example | Required? |
|----------|-------------------|-----------|
| `CLASSIFY_API_URL` | `http://localhost:8000` | **Yes** — points Next.js API routes to the FastAPI server |
| `GOOGLE_SHEET_WEBHOOK_URL` | `https://script.google.com/macros/s/.../exec` | Optional — logs subscriber emails to Google Sheets |
| `DATABASE_URL` | Pooled Neon URL as restricted `fyp_runtime` | Required only for database operations; server-only |
| `DIRECT_DATABASE_URL` | Direct Neon owner URL | Local migration/setup scripts only; never Vercel app runtime |
| `APP_DATABASE_ENV` | `development` | Required by development database scripts |
| `BETTER_AUTH_URL` | `http://localhost:3000` | Required; full FYP origin for cookies and email links |
| `BETTER_AUTH_SECRET` | Random 32+ character secret | Required for auth sessions |
| `CRON_SECRET` | Random 32+ character secret | Required for the daily visitor retention job |

> `.env.local` is git-ignored. Copy `.env.local.example` and fill in values before starting.

Public username/password signup at `/register` requires one unchecked versioned
storage agreement; `/login` signs in and `/account` shows owner-scoped progress.
No email verification, SMTP, OAuth or application MFA configuration is required.
Usernames are immutable lowercase names; internal non-deliverable addresses stay
server-only. Account/guest histories stay separate, and login never renews
withdrawn or expired consent. Guest classification/session-only use remain
database independent. `/admin` uses a verified enabled administrator email plus
a configurable six-to-nine-dot pattern and retains eight-hour/30-minute limits. See `frontend/docs/public-access.md` and
`frontend/docs/basic-accounts-plan.md` for implementation and verification status.
Production migration and release remain a separate increment.

The approved Neon/admin follow-on phases are 7 (foundation), 8 (accounts/access),
9 (collection/retention), 10 (admin portal), and 11 (deployment). Follow the phase
build/commit/review rule. Setup and current phase status are documented in
`frontend/docs/database-foundation.md`. Non-secret branch metadata is in
`frontend/neon.project.json`; production remains empty until the deployment phase.

**Health-check URLs:**

| URL | Purpose |
|-----|---------|
| `http://localhost:3000` | Main web app |
| `http://localhost:3000/api/classify` | Next.js proxy → FastAPI `/classify` |
| `http://localhost:3000/api/keepalive` | Render keep-alive ping endpoint |
| `http://localhost:3000/admin/login` | Administrator pattern sign-in |
| `http://localhost:3000/admin` | Protected Phase 10 portal |

---

## Version-3 hosted operations

The release baseline includes `model-training/final_v4_fyp` (`c9a4787`). Follow
[current deployment settings](docs/technical/reference/deployment/vercel-render-neon.md).
Neon project metadata now targets the separate `Fruitelligence DB` project in
`aws-us-east-2`; the previous `agrovisoon-fyp` project remains untouched.
Keep `OPERATIONS_LIVE=0` until preflight, migrations 0009-0015, runtime grants
and real site assignments are verified; then set it to `1` on Vercel and redeploy.
`OPERATIONS_PREVIEW` is loopback development-only. Owner credentials and
`OPERATIONS_SITE_*` provisioning values are local operator settings, never
Vercel runtime secrets. Render still hosts only the existing classifiers.
The public synthetic geofencing preview is separately enabled with
`GEOFENCING_PUBLIC_PREVIEW=1`; it stores state per visitor in browser storage.
The final-v4 public geofencing demo uses browser-local synthetic data and is
enabled with `GEOFENCING_PUBLIC_PREVIEW=1`. It never writes the protected
operations database. Its development shared-storage mode remains separate and
requires a development database configuration.

## Optional FYP dataset connector

Workbench Phase 2 uses four Neon staging tables and a separate outbound Python
connector. From `frontend`, run `npm.cmd run workbench:connector-setup` once,
then restart the FYP website. From the repository root run
`python backend/model_workbench/connector.py` (or add `--once` for one attempt).
This foreground process is independent of `dev.ps1`/`stop-dev.ps1`; stop it with
Ctrl+C. It does not train models or alter existing inference routes.

Website-only settings: `WORKBENCH_CONNECTOR_TOKEN_HASH`,
`WORKBENCH_STAGING_MAX_BYTES` (500000000), and `WORKBENCH_DATABASE_MAX_BYTES`
(850000000). The raw token lives only in ignored
`backend/model_workbench/.connector.local.json`. Connector overrides:
`WORKBENCH_APP_URL`, `WORKBENCH_CONNECTOR_TOKEN`, `WORKBENCH_DATA_DIR`.
See [workbench operations](frontend/docs/model-workbench-setup.md). Never print
or commit the connector configuration or database environment files.

## Optional FYP candidate-model service

Workbench Phase 3 uses a separate, single-worker service for importing and testing
candidate models. It leaves the existing public inference routes unchanged.
From `frontend`, run `npm.cmd run workbench:candidate-setup` once, restart the
FYP website, then start this foreground process from the repository root:

```powershell
python -m uvicorn backend.model_workbench.candidate_service:app --host 127.0.0.1 --port 8001 --workers 1
```

Stop with Ctrl+C; this service is separate from `dev.ps1`/`stop-dev.ps1`.
Website-only `WORKBENCH_CANDIDATE_URL` selects a fixed receiver origin. The
separate `WORKBENCH_CANDIDATE_TOKEN` is server-only and is also available to the
receiver through ignored `backend/model_workbench/.candidate.local.json`.
`WORKBENCH_CANDIDATE_DIR` overrides receiver storage. Never print or commit
candidate credentials. See [workbench operations](frontend/docs/model-workbench-setup.md)
and [artifact contract](frontend/docs/model-workbench-artifact.md). Initial setup
is local; hosted operation requires a securely reachable receiver, since the
outbound dataset connector does not serve inference.

## FYP dataset preparation and publishing CLI

From the repository root, run `python backend/model_workbench/pipeline.py fetch`,
then `prepare --submission UUID` using the same entry script. Preparation writes
a review report; supply explicit `--decisions FILE` before creating grouped
training/validation splits and training-only augmentation. It preserves originals.
After external training, use `package --prepared MANIFEST --weights FILE` with
EfficientNetV2-S Safetensors, then `publish --package DIRECTORY` to activate the
validated candidate through the separate receiver on port 8001. The script reuses
the existing connector/candidate configurations; it adds no credentials or ports.
Training is not executed. See [pipeline operations](frontend/docs/model-workbench-pipeline.md).

## Geofencing preview storage

The development geofencing preview defaults to the local state file under
`.dev-runtime/`. Set `GEOFENCING_PREVIEW_STORAGE=neon` after completing the
development migration and grants to share the preview through the configured Neon
branch. See [database setup](frontend/docs/database-foundation.md#geofencing-preview).

## Port Summary

| Service | Port | Process |
|---------|------|---------|
| FastAPI backend | 8000 | `python` (uvicorn) |
| Next.js frontend | 3000 | `node` (Next.js dev server) |
| Optional candidate-model receiver | 8001 | `python` (separate uvicorn worker) |

---

## Adding a Python Virtual Environment (optional)

If you want to isolate backend dependencies:

```powershell
cd backend\api_server
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Then update the `$backendCmd` line in `dev.ps1` to activate the venv first:

```powershell
# In dev.ps1, replace the $backendCmd assignment with:
$backendCmd = "cd /d `"$backendDir`" && call .venv\Scripts\activate.bat && python -m uvicorn main:app --reload --port 8000"
```
