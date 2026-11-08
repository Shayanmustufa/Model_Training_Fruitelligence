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
