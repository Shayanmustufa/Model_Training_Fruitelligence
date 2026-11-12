# Phase 10: FYP admin portal

Phase 10 replaces the placeholder `/admin` page with a portal for the **Neon
development** branch. The production branch and existing Vercel deployment
remain unchanged until Phase 11. The portal follows the orchard mock's cards,
filters, distribution bars, table, mobile cards, and detail dialog, using the
FYP theme and English, Urdu, and Arabic translations with RTL layout.

Sign in at `/admin/login` using the provisioned administrator account and password.
Application MFA is excluded by user request in the Google restoration; SMTP is
unrelated and remains deferred. The eight-hour absolute and 30-minute idle session
limits still apply. Every admin page and API checks the current session and enabled
administrator membership. Public Google registration cannot create an admin.

The portal provides Overview, Visitors, Health profiles, Subscribers, Scan
activity, Audit log, and Settings. The summary cards and fruit/variety
distributions use recorded, consented rows. Data views support server-side
search, date and relevant country/language/condition/outcome filters, sorting,
and pagination. Visitor details show original questionnaire answers, consent,
visits, and recent scans; the Scan activity view can show all scans for a visitor.
Settings displays the fixed optional-account policy; visitor login enforcement
cannot be enabled. See [current access policy](./public-access.md).

`/api/admin/overview`, `/visitors`, `/health-profiles`, `/subscribers`,
`/scans`, and `/audit` return private, uncached data. `/visitors/{id}` returns
details. `/exports?dataset=...` exports the current filtered dataset as CSV,
including audit records. Spreadsheet formula-leading cells are neutralized.
Exports are capped at 50,000 rows. Visitor and subscriber DELETE routes require
a same-origin JSON request with `{"confirm":true}`. Visitor deletion cascades
to profile, consent, visits, and scans; the Auth account remains. Sensitive
list/detail reads, exports, deletions, and access-switch changes create audit
entries without health answers or exported data in the audit log.

Validation from `frontend/`: `npm.cmd run build`, `npm.cmd run i18n:check`,
`npm.cmd run test:auth`, and `node scripts/test-admin-portal-routes.cjs` while
the built frontend and local backend are running. The live route test requires
the development Neon URL, creates fictional visitor/subscriber records, checks
authorization, filtered counts, detail answers, scan history, CSV escaping,
audit entries and confirmed deletion, then removes its fixtures. Existing
classifier checks remain in the Phase 9 document.
