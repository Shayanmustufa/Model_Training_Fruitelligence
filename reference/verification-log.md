# Farm to dispatch progress

The [approved plan](docs/farm-to-dispatch-plan.md) remains the scope. The checkout is a source copy without Git metadata. Use [the local preview](http://127.0.0.1:3101/operations-preview) and **Load Ajwa scenario** for manual checks.

| Plan phase | Implemented and checked | Remaining |
| --- | --- | --- |
| A · Baseline and contracts | Shared operations commands and preview, protected admin and staff routes, site-role provisioning. Earlier local production smoke returned a login redirect and API 401 for anonymous staff requests. | Compare the other checkout’s inventory contracts and verify authenticated sessions on Neon. |
| B · Farm and lifecycle | Farm and named plot polygons, independent crop cycles, report approvals, measurements, private field attachments and harvest provenance. Owner-only spatial SQL backfills PostGIS revisions and indexes new copies through a trigger. | Apply and verify the spatial companion on the authorized Neon branch. |
| C · Stock and logistics | Partial receipts and bins, safe relocations and reversals, count approval, transactional stock outbox and owner handoff. Local database checks exercised duplicate receipt replay, concurrent allocation, ordered acknowledgement and rollback. | Map warehouse and lot IDs and verify the actual receiver and inventory ownership. |
| D · Processing and assurance | Catalog and imports, processing templates, mass balance, quality hold and release, packing and reviewed-rule assessment. Local tests and the browser demo exercised the held lot and clearance gate. | Connect verified destination rules and the external quality evidence source where available. |
| E · Dispatch and trace | Shipping, dated document register, PDF/image attachments, dispatch and delivery, returns with disposition, recall and QR labels. Earlier smoke reached the QR trace and posted a return. Private attachments passed TypeScript checking and generated migration 0012. | Rehearse an authenticated upload/download, check discard and rework in the protected deployment, and scan a label from a second device using the permanent HTTPS host. |
| F · Integration and release | Ordered Drizzle migrations, restricted grants, CLI provisioning and handoff instructions, and a shared operations overview. Earlier production builds completed locally. | Reconcile the external schema and privileges, rehearse on Neon, and verify the final deployment. |

First unresolved dependency is the other checkout’s inventory contract. Continue independent implementation while that and the authorized Neon branch remain unavailable.

Latest checks passed. TypeScript compiled, the disposable PostgreSQL workflow applied the current migrations, and Chrome rendered the overview’s 56 kg output from 58 kg input before completing the existing Ajwa smoke path. The local preview was restarted on port 3101.

Field attachment check passed in the disposable database. The fixture saved a PDF with a cultivation report and retrieved the same bytes as the submitting farmer. TypeScript passed.

Quality inspection and clearance assessment attachments reuse migration 0012. The local database smoke linked a PDF to each decision and retrieved the clearance file byte for byte. TypeScript passed.

PostGIS smoke passed in an isolated PGlite environment. It applied the spatial companion to a saved farm and plot, checked geometry and area, and verified that the restricted runtime role appends new indexed revisions through the trigger. The application’s package dependencies were unchanged.

Boundary revisions now retain survey source, survey date and optional accuracy, and the farm workspace flags overlapping plot interiors. The local workflow smoke saved provenance for a revised plot, reported its overlap, and kept the original boundary revision on the earlier harvest. TypeScript passed.

Inventory handoff includes an offline mapping command and rehearsal manifest. The smoke mapped a synthetic 50 kg harvest movement to receiver lot and location IDs while preserving the event key. TypeScript passed. Real IDs and receiver acknowledgement remain pending.

Consignment labels now have their own public trace and revocation lifecycle. Migration 0013 adds the token table. The local database smoke verified that release issues a consignment token, the public projection exposes only summary fields, and a package recall changes the consignment summary. TypeScript passed. A physical scan against the final HTTPS host remains open.

The quality form can attach a date-variety prediction with checkpoint fingerprint, confidence and an input hash. The real classifier smoke identified the Ajwa fixture and returned its model fingerprint. TypeScript passed. A separate external quality-assessment service still requires its real interface, if available.

The protected overview displays inventory handoff counts and the oldest pending revision. The local database smoke acknowledged one batch and verified the status as the restricted runtime role, which can read status columns only. TypeScript passed. Apply the updated grants during Neon rehearsal.

Warehouse pickups now record a transfer reference, carrier and destination. Receipts settle that transfer and require a bin at its destination, while older unlinked pickups remain receivable. The local workflow smoke posted a partial receipt and verified the bin balance and remaining transfer weight. TypeScript passed.

Supervisors can close a transfer with a confirmed shortage. The smoke closed a partially received transfer and verified that the outstanding 10 kg moved to the shortage ledger location, outside available stock. TypeScript passed.

Rule publishing accepts a replacement version and retires the previous version atomically. Migration 0014 preserves the replacement reference, which appears when staff try to use a superseded version. The local database smoke verified both changes and TypeScript passed. Actual destination rule data still needs owner review.

Mixed-lot packages record the weight from each processed lot. Shipment review, dispatch, returns and recall follow all allocations, and public trace can list each source lot code. The local smoke packed two released lots and verified that recalling the second lot flags the mixed box. TypeScript passed.

The site audit view exposes operation revisions, actors, timestamps and selected record IDs to assigned supervisors, compliance reviewers and auditors. The local database smoke verified that a site auditor can read the latest action and page backward without repeating revisions. TypeScript passed.

Quality inspections can record sample count, defect percentage, moisture, water activity and mean fruit weight alongside the reviewer decision. The local database smoke saved an inspection with a zero-valued result and a fractional reading. TypeScript passed.

Read-only Neon preflight now checks migration history, untracked operations tables, and PostGIS readiness before applying changes. The disposable database smoke matched the applied migration ledger to the local files. TypeScript passed. The live check awaits authorized exhibition Neon configuration.

Updated the plan's release checklist to reflect the implemented PostGIS companion, private attachments, QA measurements, and migration preflight. Verified the revised phase entries in the Markdown source. Catalog index coverage remains a local follow-up.

The shared catalog workspace now reuses sorted normalized search terms for the current snapshot. The existing operations smoke verified catalog alias search and merge behavior. TypeScript passed.

The current frontend production build passed after the catalog change. Next.js generated the protected operations and trace routes. This compile check did not exercise authenticated requests or the permanent host.

Production runtime smoke with operations enabled returned 404 for the demo preview and redirected the anonymous staff page to login. The admin page returned 200 through its fallback path when run without Neon configuration, so the expected admin login redirect remains unverified in this configuration. The smoke server was stopped.

Admin requests without a session cookie now redirect before database initialization. The production build passed. With live operations enabled, the runtime smoke confirmed preview 404, staff and admin login redirects, and HTTP 401 on both protected operations APIs. Authenticated Neon checks remain open.

Neon preflight now distinguishes branch configuration failures from connection or database failures without printing credentials. The command exited before connecting with a configuration message on this checkout. TypeScript passed. Live Neon reachability remains unverified.

Local browser regulation smoke set demo-held to the violation scenario. It showed Clearance blocked (MRL exceeded), disabled Release for dispatch, offered no Post dispatch action for that consignment, and left it in Draft.
