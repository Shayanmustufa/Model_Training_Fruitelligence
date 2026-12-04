# Fruitelligence FYP

Fruitelligence is a final-year project with image classification for date varieties
and fruit quality, plus a geofencing demo that follows a harvest from orchard to
shipment. The Next.js app lives in [frontend/](frontend/) and the FastAPI classifier
in [backend/](backend/).

## Prerequisites

- Git and Git LFS for cloning the project and retrieving LFS assets.
- Node.js 22 LTS or newer with npm. Next.js requires at least Node.js 20.9.
- Python 3.13 with pip and venv.
- Internet access for the initial dependency install, Google Fonts during the
  frontend build, and OpenStreetMap tiles during the demo.

## Run locally on Windows

Clone the release branch and retrieve its assets.

```powershell
git lfs install
git clone --branch final_v4_fyp --single-branch https://github.com/Shayanmustufa/Model_Training_Fruitelligence.git
cd Model_Training_Fruitelligence
git lfs pull
```

Install the frontend packages and backend dependencies.

```powershell
cd frontend
npm.cmd ci
Copy-Item .env.local.example .env.local
cd ..
python -m venv backend\api_server\.venv
.\backend\api_server\.venv\Scripts\python.exe -m pip install -r backend\api_server\requirements.txt
powershell -ExecutionPolicy Bypass -File .\dev.ps1
```

Open [the app](http://localhost:3000). The [API health check](http://localhost:8000/health)
reports when the classifier is ready, and the [API reference](http://localhost:8000/docs)
lists the inference endpoints. The launcher starts both services and writes logs under
`.dev-runtime/`. Stop them with `.\stop-dev.ps1`. If port 3000 or 8000 is occupied, use
`.\dev.ps1 -FrontendPort 3100 -BackendPort 8100`. The launcher sets the classifier URL
to the selected backend port.

For a manual launch on macOS, Linux, or Windows, see the
[setup guide](docs/final-v4-setup.md#manual-launch).

## Geofencing demo

Set `OPERATIONS_PREVIEW=1` in `frontend/.env.local` and restart the development
services. Open **Ecosystem → Open the geofencing demo**, or visit
[the local preview](http://localhost:3000/operations-preview).

The preview includes a synthetic orchard and four example farmers. Use **Demo role**
to switch between Supervisor, Farmer and Warehouse. Open the
[walkthrough](docs/final-v4-setup.md#walk-through-a-shipment) for the full workflow.
The local app can run guest classification and the demo without database credentials.
[Optional Neon setup](docs/final-v4-setup.md#optional-shared-neon-storage) is documented
separately.

## Checks

Run these from `frontend/`. On Windows PowerShell, use `npm.cmd` if the npm shim is
blocked by the execution policy.

```sh
npm run test:geofencing
npm run test:operations
npm run test:db
npm run i18n:check
npm run build
```

See the [documentation index](docs/INDEX.md) for the application plans, model workbench,
account setup, and project history.
