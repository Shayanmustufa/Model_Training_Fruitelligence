<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Application purpose

This is the academic FYP frontend. Its implementation plan is
`../docs/fyp/plans/mom_1_1_frontend_plan.md`; project documents are catalogued in
`../docs/INDEX.md`. Keep this application independent of `frontend-local`.
Both frontends use the shared `../backend` inference service through the
server-only `CLASSIFY_API_URL` setting.

From the workspace root, start this app and the backend with
`.\dev.ps1 -Frontend frontend`. Run application commands from this directory.

Phase 8 account setup and the deferred Gmail App Password to-do are documented
in `docs/phase-8-accounts.md`. Runtime needs `DATABASE_URL`, `BETTER_AUTH_URL`,
and `BETTER_AUTH_SECRET`. Development migration and administrator setup use
`DIRECT_DATABASE_URL` with `APP_DATABASE_ENV=development`; the direct owner URL
must not be configured as the application runtime credential.

Public Google authentication is optional: `/login` combines an unchecked
disclaimer/storage agreement and Sign in with Google for registration and login.
Guest homepage/classification and session-only questionnaire use must never depend
on auth/database availability or saved login settings. Public email/password
onboarding and SMTP remain deferred. Both server-only Google OAuth credentials
are required; see `docs/google-sign-in.md`. Account storage needs explicit current
consent; guest storage stays separate and histories must not silently merge.
Only verified enabled provisioned administrators sign in through `/admin` with
their password. Application MFA is excluded by user request; preserve existing
factor records and administrator eight-hour/30-minute session deadlines.
See `docs/public-access.md` and the restoration audit for validation/release status.

Phase 11 production setup is documented in `docs/phase-11-deployment.md`.
One-time production commands use process-only `PRODUCTION_DIRECT_DATABASE_URL`,
`PRODUCTION_DATABASE_URL`, `APP_DATABASE_ENV=production`, and an explicit
`--production` flag. Vercel runtime receives only the restricted pooled URL as
`DATABASE_URL`; never put the direct owner URL in Vercel.
When production is served from multiple aliases, set
`BETTER_AUTH_ADDITIONAL_ORIGINS` to the exact comma-separated HTTPS origins.
