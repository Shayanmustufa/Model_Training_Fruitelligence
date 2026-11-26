<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Application purpose

Current account direction (2026-11-12): username/password public accounts and
saved per-user progress; see `docs/basic-accounts-plan.md` and
`docs/public-access.md`. Google/SMTP experiments are inert historical sources in
`archive/auth-experiments/`. Production migration/release is a separate increment.

This is the academic FYP frontend. Its implementation plan is
`../docs/fyp/plans/mom_1_1_frontend_plan.md`; project documents are catalogued in
`../docs/INDEX.md`. The pitching application is in the sibling
`../../Fruitelligence pitching/` project. This FYP frontend uses its own
`../backend` inference service through the server-only `CLASSIFY_API_URL` setting.

From the workspace root, start this app and the backend with
`.\dev.ps1 -Frontend frontend`. Run application commands from this directory.

Phase 8 account setup is documented in `docs/phase-8-accounts.md`. Runtime needs
`DATABASE_URL`, `BETTER_AUTH_URL`, and `BETTER_AUTH_SECRET`. Development migration
and administrator setup use `DIRECT_DATABASE_URL` with
`APP_DATABASE_ENV=development`; never use owner credentials in application runtime.

Public `/register` accepts username/password and explicit versioned storage
consent. `/login` uses username/password; `/account` exposes owner-scoped progress
and password-confirmed controls. No SMTP/OAuth/application MFA is required.
Guest homepage/classification and session-only use remain database independent.
Account storage requires current consent, guest histories never merge, and login
never recreates withdrawn/expired consent. Administrators use verified email and
password through `/admin`, retaining enabled membership and eight-hour/30-minute
deadlines. Preserve legacy provider/admin records and reject old public sessions.

Phase 11 production setup is documented in `docs/phase-11-deployment.md`.
One-time production commands use process-only `PRODUCTION_DIRECT_DATABASE_URL`,
`PRODUCTION_DATABASE_URL`, `APP_DATABASE_ENV=production`, and an explicit
`--production` flag. Vercel runtime receives only the restricted pooled URL as
`DATABASE_URL`; never put the direct owner URL in Vercel.
When production is served from multiple aliases, set
`BETTER_AUTH_ADDITIONAL_ORIGINS` to the exact comma-separated HTTPS origins.
