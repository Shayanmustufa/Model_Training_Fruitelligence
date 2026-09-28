# Admin Dashboard — Implementation Plan

## Background & Goal

The Agrovisoon / Fruitelligence site is a **stateless** Next.js 16 (App Router) + FastAPI (Python) application. Currently, user health profiles are kept only in component state — nothing is persisted between sessions, and no backend database exists.

The goal is to add a **password-protected admin dashboard** at `/admin` that displays:
- A table/feed of every **scan event** (date variety identified, confidence, timestamp).
- Per-user **health profile data** (conditions: diabetes, hypertension, anemia, constipation, weight management) linked to each scan.
- Aggregate analytics (most-scanned variety, condition breakdown, etc.).

---

## Open Questions

> [!IMPORTANT]
> **Please answer these before I start building.** They determine the whole data layer and auth approach.

### 1. Database / Persistence
The project currently has **no database at all**. Which option do you prefer?

| Option | What it means |
|--------|---------------|
| **A — Google Sheets (zero-infrastructure)** | Every scan POSTs to your existing `GOOGLE_SHEET_WEBHOOK_URL` Google Apps Script. The admin dashboard reads from the same Sheet via the Apps Script. No new service needed. |
| **B — Supabase (hosted Postgres, free tier)** | A real relational database in the cloud. Next.js reads/writes directly using the Supabase JS client. Gives proper querying, row-level security, and can scale. |
| **C — Firebase Firestore** | Google's NoSQL cloud database. Easy real-time listening, generous free tier, good for rapidly-changing data. |
| **D — Local JSON file (dev-only)** | Writes scan records to a JSON file on disk via a Next.js API route. **Only works locally** — not suitable for Vercel deployment. |

### 2. Admin Authentication
How should the admin page be protected?

| Option | What it means |
|--------|---------------|
| **A — Hardcoded secret password in env** | Single `ADMIN_PASSWORD` env var checked server-side. Simple, no user management. |
| **B — NextAuth.js with GitHub/Google OAuth** | Only specific Google/GitHub accounts can log in. Adds a proper session. |
| **C — Supabase Auth** | If you choose Supabase for DB, use its built-in auth (email + password). |
| **D — No auth (internal/local only)** | Dashboard is publicly accessible — only suitable if the project is never deployed publicly. |

### 3. What data should be captured per scan?
Currently, classification happens client-side and nothing is logged. I need to know which fields to store:

- [ ] Date variety identified (e.g., "Ajwa")
- [ ] Confidence score (e.g., 94.2%)
- [ ] Timestamp
- [ ] User health profile snapshot (conditions active at time of scan)
- [ ] Overall health recommendation result (beneficial / not_recommended / mixed)
- [ ] Country (from profile)
- [ ] Image filename
- [ ] Session/anonymous user ID (randomly generated per browser session)

Are all of these desired, or only a subset?

### 4. Should the user's health profile be persisted to the database?
Currently, the profile exists only in React state and is cleared on page refresh. Should we:

- **A** — Save profiles to the database (anonymous session ID → profile mapping), so users get their profile back on return.
- **B** — Keep the profile in `localStorage` only (client-side, no DB entry for profiles — only scans are logged).
- **C** — Save the full profile to the DB linked to each scan, but not persist it for the user between sessions.

### 5. Dashboard scope
Which of these views should appear in the admin dashboard?

- [ ] **Scan log** — Chronological table of all scans with variety + confidence + timestamp + health recommendation
- [ ] **User profiles table** — All submitted health profiles (anonymized by session ID)
- [ ] **Analytics overview** — Charts: variety distribution, condition breakdown, scan volume over time
- [ ] **Export to CSV** — Download button for raw data
- [ ] **Real-time updates** — Dashboard refreshes as new scans come in

### 6. Admin URL / Route
Should the admin be at:
- **A** — `/admin` (a new Next.js App Router route, part of the same site)
- **B** — A completely separate Next.js app or HTML page in the same repo

---

## Proposed Architecture (Assuming Supabase DB + env-based password auth)

> This section describes the **default plan** I'll execute once you answer the open questions. It may change based on your answers.

```
Browser → POST /api/classify → FastAPI backend → returns variety
                ↓
        POST /api/admin/log-scan  (new Next.js route)
                ↓
        Supabase Postgres table: `scan_events`
                ↓
        Admin at /admin reads from Supabase
```

### Database Schema (Supabase)

**`scan_events` table:**
| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid (PK) | Auto-generated |
| `created_at` | timestamptz | Scan timestamp |
| `variety` | text | e.g. "Ajwa" |
| `confidence` | float4 | e.g. 94.2 |
| `session_id` | text | Anonymous browser session ID |
| `diabetes` | bool | Health profile at scan time |
| `hypertension` | bool | |
| `anemia` | bool | |
| `constipation` | bool | |
| `weight_management` | bool | |
| `overall_recommendation` | text | "beneficial" / "not_recommended" / "mixed" / "neutral" |
| `country` | text | From profile, nullable |

---

## Proposed Changes (Subject to Open Question Answers)

### Data Layer

#### [NEW] `src/lib/db.ts`
Supabase client initialization + typed helper functions for inserting and querying scan events.

#### [MODIFY] `src/lib/healthRecommendations.ts`
No structural changes — types are already exportable. Will re-export `UserProfile` and `MultiRecommendationResult` for use in API routes.

---

### API Routes

#### [NEW] `src/app/api/admin/log-scan/route.ts`
`POST` — accepts `{ variety, confidence, userProfile, recommendation }`, inserts a row into `scan_events`. Called from the client after a successful classification.

#### [NEW] `src/app/api/admin/scans/route.ts`
`GET` — server-side protected route (checks `Authorization` header or cookie against `ADMIN_PASSWORD`). Returns all scan records from Supabase, sorted by `created_at DESC`.

#### [NEW] `src/app/api/admin/login/route.ts`
`POST` — accepts `{ password }`, compares against `ADMIN_PASSWORD` env var. Sets an HTTP-only cookie `admin_token` on success.

---

### Frontend — Admin Dashboard

#### [NEW] `src/app/admin/page.tsx`
The main admin dashboard page. Server-side: checks for valid `admin_token` cookie, redirects to `/admin/login` if missing. Renders the full dashboard UI.

#### [NEW] `src/app/admin/login/page.tsx`
Simple login form — single password field. On submit, POSTs to `/api/admin/login`. On success, redirects to `/admin`.

#### [NEW] `src/app/admin/layout.tsx`
Layout wrapper for all `/admin` routes (no navbar/footer from the main site).

#### [NEW] `src/components/admin/ScanTable.tsx`
Paginated table of scan events. Columns: Timestamp, Variety, Confidence, Health Conditions (badges), Recommendation, Country.

#### [NEW] `src/components/admin/AnalyticsCards.tsx`
KPI cards: Total Scans, Most Scanned Variety, Most Common Health Condition, Avg Confidence.

#### [NEW] `src/components/admin/VarietyChart.tsx`
Pie / bar chart showing variety distribution. Uses a lightweight chart library (Recharts or Chart.js — **no Recharts currently installed**, will add).

---

### Client-Side: Scan Logging

#### [MODIFY] `src/components/sections/AIClassifierDemo.tsx`
After a successful classification, fire-and-forget a `POST /api/admin/log-scan` with variety, confidence, userProfile snapshot, and recommendation result. This is non-blocking — scan results still display immediately.

---

### Environment Variables

#### [MODIFY] `.env.local` and `.env.local.example`
Add:
```
ADMIN_PASSWORD=your_secret_password
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJh...
SUPABASE_SERVICE_ROLE_KEY=eyJh...
```

---

## Verification Plan

### Automated
- TypeScript compilation: `npm run build` must pass with no type errors.

### Manual
1. Classify a date variety with a health profile set → verify a row appears in the Supabase `scan_events` table.
2. Navigate to `/admin/login` → incorrect password is rejected → correct password grants access.
3. Admin dashboard shows the logged scan with correct variety, confidence, and health profile data.
4. Analytics cards reflect the correct counts.
5. Navigating to `/admin` without a valid session cookie redirects to `/admin/login`.
