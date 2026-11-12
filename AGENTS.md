# Agrovisoon – Repository Agent Guide

> Source of truth for all coding agents working in this repo.
> Keep this file up-to-date when ports, env vars, or start commands change.

---

## Project Layout

```
Agrovisoon/
├── backend/
│   └── api_server/          # FastAPI inference server (Python 3.13)
│       ├── main.py          # App entry-point; exposes /classify, /classify/fruits, /health
│       ├── requirements.txt # Python dependencies (PyTorch CPU, timm, ONNX Runtime, FastAPI)
│       └── render.yaml      # Render.com deployment config
├── frontend/                # Next.js 16 + React 19 + Tailwind v4 web app
│   ├── src/app/             # App Router pages & API routes
│   ├── .env.local           # Local env (git-ignored) – copy from .env.local.example
│   └── .env.local.example   # Reference for required env vars
├── dev.ps1                  # Launch both servers (one window each)
├── stop-dev.ps1             # Kill both servers by port
└── docs/
    └── mom_1_1_frontend_plan.md  # Active implementation plan (phases 1-6)
```

---

## Agent Rules

- **Stack**: Next.js 16, React 19, Tailwind CSS v4, Framer Motion, Lucide. Frontend lives in `/frontend`.
- **Source of truth**: `docs/mom_1_1_frontend_plan.md`. Work **one phase at a time**, in order.
- After each phase: run `npm run build` inside `/frontend`, fix errors, then commit
  `feat(phase-N): ...` and stop for review.
- Do **not** edit the README. Do **not** touch backend code.
- Existing classifier flow must behave identically when Live Demo is off.
- No hardcoded user-facing strings after Phase 6 (use `next-intl` keys).

---

## Run Commands

### Quick start (recommended)

```powershell
# From repo root — opens two cmd windows, one per server
.\dev.ps1

# If PowerShell ExecutionPolicy blocks it:
powershell -ExecutionPolicy Bypass -File .\dev.ps1
```

### Stop both servers

```powershell
.\stop-dev.ps1
```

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
| `GMAIL_SMTP_USER` | `fruitelligence@gmail.com` | Historical sender; public email authentication is disabled |
| `GMAIL_SMTP_APP_PASSWORD` | Gmail App Password | Deferred; Google and administrator password login do not require SMTP |
| `ADMIN_MFA_REQUIRED` | `false` | Legacy compatibility value; application MFA is excluded by user request |
| `GOOGLE_CLIENT_ID` | Google Web OAuth client ID | Required for optional public Google signup/login; server-only |
| `GOOGLE_CLIENT_SECRET` | Google Web OAuth client secret | Required with client ID; server-only, never commit |

> `.env.local` is git-ignored. Copy `.env.local.example` and fill in values before starting.

Public Google signup/login is optional through one disclaimer checkbox and
Sign in with Google on `/login`; `/register` redirects there. Account storage
requires explicit current consent, and account/guest histories stay separate.
Guest browsing/classification and session-only use stay database-independent.
The visitor-login switch remains off. `/admin` retains verified enabled
administrator password login and eight-hour/30-minute session limits; application
MFA is excluded. SMTP and public password onboarding remain deferred. Production
uses `https://fruitelligence.vercel.app` as `BETTER_AUTH_URL`; see
`frontend/docs/google-auth-restoration-audit.md` for actual release/test status.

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

---

## Port Summary

| Service | Port | Process |
|---------|------|---------|
| FastAPI backend | 8000 | `python` (uvicorn) |
| Next.js frontend | 3000 | `node` (Next.js dev server) |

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
