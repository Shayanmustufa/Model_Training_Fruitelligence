# Project decisions

## Use Neon with server-owned FYP persistence

**Date:** 2026-11-08
**Status:** Accepted
**Files:** frontend/src/lib/db/, frontend/drizzle/, frontend/scripts/db-*.ts

In the context of the approved FYP accounts/admin plan, facing the need to retain
questionnaire answers and scan details, we decided for Neon PostgreSQL 17,
Drizzle migrations, and a restricted server-only pg role, accepting explicit
server authorization work because the browser must not hold database credentials.
This supersedes the unimplemented Supabase proposal. Better Auth 1.7.18 supplies
the generated account/MFA tables; its handlers arrive in Phase 8. Development
has fictional data and separate credentials; production migration waits for Phase 11.

## Require verified account consent and session-specific admin MFA

**Date:** 2026-11-09
**Status:** Accepted
**Files:** frontend/src/lib/auth/, frontend/src/app/admin/, frontend/src/app/api/auth/

In the context of public FYP access and a private administrative switch, we
decided to serve Better Auth from the Next.js server, require versioned storage
consent at registration, and enforce the access switch on both the homepage and
classifier API. Admin authorization checks current membership and per-session
authenticator proof with eight-hour absolute and thirty-minute idle deadlines.
Gmail SMTP is the temporary verification/reset sender; its App Password setup
remains on the Phase 8 to-do list by user request. Production rollout waits for
the deployment phase.
