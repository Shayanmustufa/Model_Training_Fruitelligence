# Phase 9: consented collection

Phase 9 uses the Neon **development** branch only. The production branch and
the existing Vercel deployment are unchanged. No new migration is required;
Phase 7 created the visitor, consent, profile, scan, and subscriber tables.

The questionnaire POST at `/api/profile` retains original `yes`, `no`,
`not_sure`, and missing answers. Its response also includes the legacy boolean
fields used for recommendations. Registered visitors save under their current
versioned consent. Guests choose storage explicitly; leaving the checkbox
clear keeps answers in the current React session and creates no visitor cookie
or row. A saved guest has a random HttpOnly cookie, never merged on login.
`DELETE /api/profile` erases a guest's visitor, profile, consent, visits, and
scans. Registered visitors use `/api/account/consent` to withdraw.

Manual upload and explicit camera capture send a UUID request ID and capture
mode to `/api/classify`. The server forwards only the image to FastAPI, so the
inference response and `Server-Timing` remain intact. It records accepted and
unrecognized results under current consent; transport failures and automatic
live inference never become scan rows. Retries with the same UUID produce one
row. The `X-Scan-Saved` response header states whether storage succeeded.
Images and filenames are never stored in Neon.

Newsletter subscriptions now use Neon. Duplicate requests preserve the first
subscription time. Google Sheets remains an optional notification sent only
after the database write; a notification failure cannot undo the subscription.
The Python inference backend receives no subscriber or profile writes.

`frontend/vercel.json` schedules `GET /api/cron/retention` daily at 03:00 UTC
once Phase 11 deploys this version. Set a random `CRON_SECRET` of at least 32
characters in each Vercel environment. The route accepts only its matching
Bearer token and deletes visitor records inactive for more than 180 days in
batches, cascading to health and scan data. Auth accounts and newsletter
subscriptions have separate lifecycles. Vercel documents the [cron configuration](https://vercel.com/docs/project-configuration/vercel-json#crons)
and [secret header](https://vercel.com/kb/guide/daily-digest-bot-with-chat-sdk-and-workflow-sdk).

Validation from `frontend/`: `npm.cmd run build`, `npm.cmd run i18n:check`,
`npm.cmd run test:detector`, `npm.cmd run test:live-profile`, and
`npm.cmd run test:live-classification`. The PGlite auth test is
`npm.cmd run test:auth`. The pure collection test is
`node --import tsx scripts/test-collection.ts`; the local HTTP/Neon test is
`node scripts/test-collection-routes.cjs` with the built FYP and backend running.
The HTTP test creates and erases a fictional guest record, checking session-only
use, original answers, manual scan deduplication, and cascading deletion.
