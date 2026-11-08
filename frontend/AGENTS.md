<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

Phase 8 account setup and the deferred Gmail App Password to-do are documented
in `docs/phase-8-accounts.md`. Runtime needs `DATABASE_URL`, `BETTER_AUTH_URL`,
and `BETTER_AUTH_SECRET`. Development migration and administrator setup use
`DIRECT_DATABASE_URL` with `APP_DATABASE_ENV=development`; the direct owner URL
must not be configured as the application runtime credential.
