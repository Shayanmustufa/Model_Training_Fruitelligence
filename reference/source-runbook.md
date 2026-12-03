## Farm operations preview

Start a separate development frontend from `frontend/`. The preview uses
synthetic records and keeps manual changes in the current browser.

```powershell
$env:OPERATIONS_PREVIEW = '1'
npm.cmd run dev -- --hostname 127.0.0.1 --port 3101
```

Open [the operations preview](http://127.0.0.1:3101/operations-preview)
and choose **Load Ajwa scenario** for a held shipment, a ready shipment and
package history, or **Start empty** to enter each step. In the trace tab,
select `demo-box-02` to download its QR label. The local trace URL uses the
same browser's stored scenario. This preview needs no admin login or Neon
connection. Run `npm.cmd run test:operations` to check workflow rules.

The sample includes a mapped warehouse and the `bin-demo-dry` storage bin.
Try moving part of a lot into the bin and then posting its reversal. After
dispatching the ready consignment, use **Receive returned packages** to
post the selected package into return quarantine and check its trace status.
In **Catalog**, look up the sample carton by its alias `Sample box`. In
**Processing and packing**, inspect the completed SOP run and the held
standard output. Only the released premium lot is offered for packing.
With the classifier API running, **Quality release → Attach model observation**
can predict a variety from an inspection photo. Start the preview with
`CLASSIFY_API_URL=http://127.0.0.1:8100` if the classifier runs on the
exhibition backend port. The reviewer still records the quality decision.
Use **Physical stock counts** in **Inventory and transfers** to compare a
weigh-in with the ledger. A live supervisor must be a different user from
the person who entered the count. Any movement at the counted location
requires a fresh count before an adjustment can be approved.

In **Farm and crop**, switch **Cycle for reporting** to the East orchard’s
Amber cycle to try an independent season. For a new cycle, save a named
plot inside the farm boundary, add its variety in **Catalog**, then
register the cycle. Each stage advance records an observation and date.
Harvest lots retain the plot revision and approved report they were
created from. A new boundary revision requires fresh approval for later
harvests.

Expand **Record measured field conditions** in the report or stage form
to capture tree count, irrigation, rainfall, yield estimates, maturity,
and pest incidence. Measurements are optional and stored with their
report or observation.

See the [implementation plan](../docs/farm-to-dispatch-plan.md) for the
protected admin integration and database handoff.

### Protected operations rehearsal

After the owner enables PostGIS on the authorized rehearsal branch, run
the [read-only spatial checks](../docs/neon-postgis-rehearsal.sql). The
fixture checks should all return true. Review any saved plot whose
validity or farm coverage column is false before rollout.

Then apply the [owner-only spatial companion SQL](../docs/neon-postgis-install.sql).
It backfills existing revisions as indexed PostGIS polygons and keeps new
snapshot writes in sync through a database trigger. Apply it after the base
Drizzle migrations, with PostGIS installed in the public schema. Re-run
the read-only spatial checks after installation.

The Drizzle migration `0009_exhibition_operations.sql` adds site assignments,
transactional workflow snapshots and an append-only operation history. Use
`npm.cmd run test:operations-db` from `frontend/` to rehearse the migration
and restricted-role workflow in a disposable PGlite database.

Use `npm.cmd run operations:import-catalog -- ../docs/operations-catalog.fixture.json`
from `frontend/` for an offline dry run of the reference data format. Use the
fixture on disposable rehearsal data. To import an approved catalog, supply
its manifest and append `--apply` using the authorized owner connection and
an assigned supervisor's identity. Retries of the same manifest under the
same supervisor are idempotent. A conflict rolls back the entire batch.

After comparing the other checkout's schema to the exhibition baseline, use
the authorized Neon rehearsal branch. First run `npm.cmd run db:preflight`
using the configured direct owner connection. It reads the branch's
migration history, checks it against the local Drizzle files and reports
PostGIS availability. Resolve any mismatch or untracked tables before using
the repo's `db:migrate`,
`db:permissions` and `db:check` scripts in that order. The permissions script
reapplies a public-schema allowlist, so account for any tables from the other
checkout before running it. Keep secrets in the ignored local configuration.
With an existing enabled administrator, set `OPERATIONS_SITE_ID`,
`OPERATIONS_SITE_NAME`, `OPERATIONS_ADMIN_EMAIL` and a comma-separated
`OPERATIONS_SITE_ROLES` list. Run `npm.cmd run operations:provision` with the
authorized direct owner connection. Provisioning adds assignments and is
safe to repeat with the same site ID and display name.

Set `OPERATIONS_LIVE=1`, restart the frontend, and use **Farm operations**
inside the protected admin portal. Each operation checks the administrator
session and the site assignment. Migration `0010_exhibition_assurance.sql`
adds published rule versions and public trace tokens.

For a farmer, warehouse operator or supervisor with a regular username
account, use `OPERATIONS_USERNAME` in place of `OPERATIONS_ADMIN_EMAIL`
when running the owner provisioning command. After signing in with the
regular account, open `/operations` to see assigned sites. Those assignments
grant scoped workflow actions only. Revoke selected roles by passing
`--revoke` with the same site, identity and role list. Provisioning and
revocation record administrative audit entries. An unfinished field report
can be revised or submitted by its original farmer. A supervisor can
withdraw it with a recorded reason during a handover.

Prepare a reviewed dates rule file using the
[`reviewedRules` contract](../frontend/src/lib/operations/assurance-contract.ts).
Run `npm.cmd run operations:publish-rules -- path/to/rules.json` to validate the
file offline. With the authorized owner connection, append `--apply` to
publish it on the rehearsal branch. To publish a replacement and retire an
older version together, use a new version in the file and add
`--supersedes=old-version` to the publish command. Operators must reassess
pending shipments against an active version.

The compliance operator enters evidence on the shipment. Published coverage
determines required documents and the server resolves source harvests and
packed lots from the consignment. Each harvest keeps its approved field-report
revision. The supervisor can link a newer approved revision with an audited
reason. Legacy harvests require a linked structured report before they can
contribute complete evidence. Set the consignee, carrier, packing reference
and planned dispatch date before live release. Successful release issues
public links.

Migration `0012_exhibition_document_attachments.sql` adds private storage
for optional PDF, PNG and JPEG consignment attachments up to 2 MB.
Upload files through the protected workspace. Downloads require an
assigned dispatch, compliance, supervisor or auditor role.
Print the label from the trace tab using the permanent origin that scanners
will open. Return and recall states appear on the public page. Revoke a label
before issuing a replacement. Synthetic rule and clearance data stay in
the local preview.

### Inventory handoff

Migration `0011_exhibition_inventory_outbox.sql` queues every new stock
movement batch with its original operation. The owner can use the commands
below from `frontend/` after setting `OPERATIONS_SITE_ID` for the rehearsed
database and branch.

```powershell
npm.cmd run operations:inventory-outbox -- baseline
npm.cmd run operations:inventory-outbox -- next
npm.cmd run operations:inventory-outbox -- ack <revision> <downstream-receipt>
```

Compare the baseline balances with the warehouse system and agree on a
revision watermark before applying queued movements. The second command
reads the oldest pending batch without changing it. Apply the entire batch
atomically at the receiver under its `idempotencyKey`, then acknowledge the
durable receipt. On retry, reuse the same key and receipt. Keep development
and production keys in distinct receiver namespaces. Stock is represented
as integer grams. Map site, lot and location codes before applying batches,
including virtual ledger locations such as `origin` and `count-gain`.
Use the [rehearsal mapping format](../docs/operations-inventory-map.fixture.json)
and run `npm.cmd run --silent operations:map-inventory -- mapping.json batch.json`
from `frontend/` to check a saved batch or baseline offline. The output retains
the original ledger identifiers and adds receiver IDs. If a mapping is missing,
the command exits with an error before emitting a batch. Keep the same
reviewed mapping for all retries of a given idempotency key.
The external receiver and its identifiers must come from the actual
inventory integration. The current CLI exposes a manual handoff.
The protected **Overview** shows the site’s pending and acknowledged
batch counts and its oldest pending revision. Reapply `db:permissions`
on the rehearsal branch to enable the status fields for the runtime role.

The copied website still contains account and admin code from FYP. Those features
need a separate exhibition database and credentials before use; no FYP database
credentials or deployment schedule are included here.
