import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { user } from "../src/lib/db/auth-schema";
import { operationAssignments, operationEvents, operationInventoryOutbox, operationRuleSets, operationSites } from "../src/lib/db/operations-schema";
import { inventoryOutbox } from "../src/lib/operations/inventory-outbox";
import { publishReviewedRules } from "../src/lib/operations/rule-publishing";
import { compareMigrationHistory } from "./migration-baseline";
import type { ClearanceEvidence, ReviewedRules } from "../src/lib/operations/assurance-contract";
import { importCatalog, prepareCatalogImport } from "../src/lib/operations/catalog-import";
import referenceFixture from "../../docs/operations-catalog.fixture.json";
import { exampleOperations } from "../src/lib/operations/demo";
import { liveRequest } from "../src/lib/operations/live-contract";
import { operationRoles } from "../src/lib/operations/permissions";
import { operationStore, OperationsError } from "../src/lib/operations/postgres";
import { balance, initialWorkflow } from "../src/lib/operations/workflow";
import { operationsRuntimeGrants } from "./operations-grants";

async function main() {
  const client = new PGlite();
  const db = drizzle(client);
  try {
    await migrate(db, { migrationsFolder: "./drizzle" });
    const ledger = await client.query<{ hash: string; createdAt: string }>(
      'SELECT hash, created_at::text AS "createdAt" FROM drizzle.__drizzle_migrations ORDER BY created_at, id',
    );
    assert.deepEqual(compareMigrationHistory(ledger.rows), {
      applied: ledger.rows.length, expected: ledger.rows.length, pending: 0, mismatchAt: null,
    });
    await db.insert(user).values([
      { id: "operator-a", email: "operator-a@example.test", name: "Operator A" },
      { id: "operator-b", email: "operator-b@example.test", name: "Operator B" },
      { id: "operator-c", email: "operator-c@example.test", name: "Reviewing supervisor" },
      { id: "operator-d", email: "operator-d@example.test", name: "Second farmer" },
    ]);
    const { events, ...snapshot } = initialWorkflow();
    assert.equal(events.length, 0);
    await db.insert(operationSites).values([{ id: "farm-a", name: "Farm A", snapshot }, { id: "farm-b", name: "Farm B", snapshot }]);
    await db.insert(operationAssignments).values([
      ...operationRoles.map(role => ({ siteId: "farm-a", userId: "operator-a", role })),
      { siteId: "farm-a", userId: "operator-b", role: "auditor" },
      { siteId: "farm-a", userId: "operator-c", role: "supervisor" },
      { siteId: "farm-a", userId: "operator-d", role: "farmer" },
    ]);
    const rules: ReviewedRules = {
      version: "test-1", reviewed: true, reviewBy: "2027-01-01",
      coverage: [
        { market: "Synthetic reviewed market", commodity: "dates", from: "2026-01-01", source: "Test scope", requiredSubstances: ["test-analyte"], requiredDocuments: ["lab"] },
        { market: "Synthetic market with missing evidence", commodity: "dates", from: "2026-01-01", source: "Test scope", requiredSubstances: ["test-analyte"], requiredDocuments: ["lab"] },
      ],
      origin: [], pic: [],
      destination: ["Synthetic reviewed market", "Synthetic market with missing evidence"].map((jurisdiction, index) => ({
        id: `test-rule-${index}`, jurisdiction, commodity: "dates", substance: "test-analyte",
        from: "2026-01-01", source: "Disposable test evidence",
        rule: { kind: "limit", maxMicrogramsPerKg: 200, residueDefinition: "test-analyte" },
      })),
    };
    await db.insert(operationRuleSets).values({ version: rules.version, rules, publishedAt: new Date("2026-01-01") });
    await client.exec('CREATE ROLE fyp_runtime; GRANT USAGE ON SCHEMA public TO fyp_runtime; GRANT SELECT (id, name) ON "user" TO fyp_runtime;');
    await client.exec(operationsRuntimeGrants);
    await client.exec("SET ROLE fyp_runtime");
    await assert.rejects(client.exec("UPDATE exhibition_operation_sites SET name = 'Unauthorized'"));
    await assert.rejects(client.exec("DELETE FROM exhibition_operation_assignments"));
    await assert.rejects(client.exec("UPDATE exhibition_operation_events SET command_id = 'Unauthorized'"));
    await assert.rejects(client.exec("UPDATE exhibition_operation_rule_sets SET retired_at = now()"));
    await assert.rejects(client.exec("SELECT * FROM exhibition_operation_inventory_outbox"));
    await assert.rejects(client.exec("UPDATE exhibition_operation_inventory_outbox SET receipt = 'Unauthorized'"));
    let clock = new Date("2026-12-02T10:00:00.000Z");
    const store = operationStore(db, () => clock);
    assert.deepEqual(await store.sites("operator-a"), [{ id: "farm-a", name: "Farm A" }]);
    await assert.rejects(store.read("operator-a", "farm-b"), { code: "SITE_FORBIDDEN" });
    let revision = 0;
    for (const { id, at, ...input } of exampleOperations()) {
      void at;
      const request = liveRequest.safeParse({ commandId: id, expectedRevision: revision, input });
      if (input.type === "evaluate") {
        assert.equal(request.success, false);
        continue;
      }
      if (!request.success) throw request.error;
      if (revision === 0) await assert.rejects(store.run("operator-b", "farm-a", request.data), { code: "SITE_FORBIDDEN" });
      if (input.type === "submit") {
        await assert.rejects(store.run("operator-d", "farm-a", request.data), { code: "REPORT_OWNER_REQUIRED" });
        const anotherDraft = liveRequest.parse({ commandId: "other-farmer-draft", expectedRevision: revision,
          input: { type: "report", notes: "Distinct farmer", treatment: "No application", cultivation: { origin: "test-origin", declaration: "none", applications: [] } } });
        await assert.rejects(store.run("operator-d", "farm-a", anotherDraft), { code: "REPORT_OWNER_REQUIRED" });
      }
      if (input.type === "release") {
        await assert.rejects(store.run("operator-a", "farm-a", request.data), { code: "WORKFLOW_REJECTED" });
        continue;
      }
      const result = await store.run("operator-a", "farm-a", request.data);
      assert.equal(result.revision, revision + 1);
      if (input.type === "receipt") {
        const replay = await store.run("operator-a", "farm-a", request.data);
        assert.equal(replay.replayed, true);
        assert.deepEqual(replay.workflow, result.workflow);
        await assert.rejects(store.run("operator-a", "farm-a", { ...request.data, commandId: "stale" }), { code: "REVISION_CONFLICT" });
        await assert.rejects(store.run("operator-a", "farm-a", { ...request.data, commandId: "duplicate-receipt", expectedRevision: result.revision }), /receipt line has already been posted/);
      }
      revision = result.revision;
    }
    const { workflow } = await store.read("operator-a", "farm-a");
    assert.equal(balance(workflow, "packed-ajwa-01", "warehouse"), 48_000);
    assert.equal((await db.select().from(operationEvents)).length, revision);
    const { packedAt, ...packing } = workflow.packages[0].packing!;
    assert(packedAt);
    const racing = ["a", "b"].map(suffix => ({
      commandId: `concurrent-${suffix}`, expectedRevision: revision,
      input: { type: "pack", lot: "packed-ajwa-01", serial: `race-${suffix}`, grams: 40_000, packing },
    }));
    const settled = await Promise.allSettled(racing.map(request => store.run("operator-a", "farm-a", liveRequest.parse(request))));
    assert.equal(settled.filter(result => result.status === "fulfilled").length, 1);
    const failure = settled.find(result => result.status === "rejected");
    assert(failure?.reason instanceof OperationsError && failure.reason.code === "REVISION_CONFLICT");
    const latest = await store.read("operator-a", "farm-a");
    assert.equal(balance(latest.workflow, "packed-ajwa-01", "warehouse"), 8000);
    revision = latest.revision;
    const evidenceFile = Buffer.from("%PDF-1.7\noperations evidence fixture");
    const upload = { mediaType: "application/pdf", bytes: evidenceFile, sha256: createHash("sha256").update(evidenceFile).digest("hex") };
    async function run(commandId: string, input: Record<string, unknown>, file?: typeof upload) {
      const result = await store.run("operator-a", "farm-a", liveRequest.parse({ commandId, expectedRevision: revision, input }), file);
      revision = result.revision;
      return result;
    }
    await assert.rejects(run("pack-held-output", { type: "pack", lot: "downgraded-ajwa-01", serial: "held-package", grams: 1000, packing }), { code: "QUALITY_RELEASE_REQUIRED" });
    const inspection = await run("inspection-attachment", { type: "review-quality", lot: "downgraded-ajwa-01",
      review: { decision: "hold", reference: "test-inspection", notes: "Review evidence attached",
        measurements: { sampleCount: 12, defectPercent: 0, waterActivity: 0.65 } } }, upload);
    const quality = inspection.workflow.lots.find(lot => lot.id === "downgraded-ajwa-01")?.quality;
    assert.equal(quality?.attachmentId, "inspection-attachment");
    assert.deepEqual(quality?.measurements, { sampleCount: 12, defectPercent: 0, waterActivity: 0.65 });
    const fullEvidence: ClearanceEvidence = {
      ruleVersion: "test-1", commodity: "dates", entryDate: "2026-12-03",
      harvests: ["field-ajwa-01", "field-ajwa-02"].map(lot => ({ lot, origin: "test-origin", declaration: "complete", applications: [] })),
      samples: [{
        lot: "packed-ajwa-01", substance: "test-analyte", residueDefinition: "test-analyte", source: "Disposable lab result",
        representative: true, sampledOn: "2026-12-02", result: { kind: "measured", microgramsPerKg: 50 },
      }],
      documents: [{ code: "lab", evidence: "Disposable report" }],
    };
    const invalid = liveRequest.safeParse({ commandId: "fake", expectedRevision: revision, input: {
      type: "assess", shipment: "demo-held", evidence: fullEvidence, decision: { resolution: "pass" },
    } });
    assert.equal(invalid.success, false);
    await assert.rejects(run("wrong-commodity", { type: "assess", shipment: "demo-held", evidence: {
      ...fullEvidence, commodity: "unrelated",
    } }), { code: "EVIDENCE_COMMODITY_MISMATCH" });
    await assert.rejects(run("wrong-scope", { type: "assess", shipment: "demo-held", evidence: {
      ...fullEvidence, harvests: [{ ...fullEvidence.harvests[0], lot: "not-a-root" }],
    } }), { code: "EVIDENCE_SCOPE_MISMATCH" });
    const hold = await run("assess-hold", { type: "assess", shipment: "demo-held", evidence: { ...fullEvidence, samples: [], documents: [] } }, upload);
    assert.equal(hold.workflow.shipments.find(item => item.id === "demo-held")?.clearance, "hold");
    assert.equal(hold.workflow.shipments.find(item => item.id === "demo-held")?.assessment?.attachmentId, "assess-hold");
    assert.deepEqual(Buffer.from((await store.attachment("operator-c", "farm-a", "assess-hold"))!.bytes), evidenceFile);
    await assert.rejects(run("release-hold", { type: "release", shipment: "demo-held" }), { code: "WORKFLOW_REJECTED" });
    const mismatch = await run("mismatch-approval", { type: "assess", shipment: "demo-held", evidence: {
      ...fullEvidence, harvests: fullEvidence.harvests.map(item => ({ ...item, origin: "different-origin" })),
    } });
    assert.equal(mismatch.workflow.shipments.find(item => item.id === "demo-held")?.clearance, "hold");
    const passInput = { type: "assess", shipment: "demo-ready", evidence: fullEvidence };
    assert.equal(liveRequest.safeParse({ commandId: "invalid-tree-count", expectedRevision: revision, input: {
      type: "report", cycleId: "east-next-season", notes: "Invalid measurement", treatment: "No application",
      cultivation: { origin: "test-origin", declaration: "none", applications: [], measurements: { treeCount: 1.5 } },
    } }).success, false);
    await run("east-draft", { type: "report", cycleId: "east-next-season", notes: "Second season awaits review", treatment: "No application",
      cultivation: { origin: "test-origin", declaration: "none", applications: [], measurements: { treeCount: 24, irrigatedLitres: 0 } } });
    assert.deepEqual((await store.read("operator-a", "farm-a")).workflow.reports.at(-1)?.cultivation?.measurements, { treeCount: 24, irrigatedLitres: 0 });
    await run("shipping", { type: "shipping-details", shipment: "demo-ready", shipping: {
      consignee: "Private recipient", carrier: "Private carrier", dispatchDate: "2026-12-02", documentRef: "Private packing reference",
    } });
    await run("ready-document", { type: "shipment-document", shipment: "demo-ready", document: {
      code: "lab", reference: "Disposable report", issuer: "Test lab", issuedOn: "2026-12-02",
    } });
    const violation = await run("assess-mrl-violation", { type: "assess", shipment: "demo-ready", evidence: {
      ...fullEvidence, samples: fullEvidence.samples.map(item => ({
        ...item, result: { kind: "measured", microgramsPerKg: 201 },
      })),
    } });
    const blockedShipment = violation.workflow.shipments.find(item => item.id === "demo-ready");
    assert.equal(blockedShipment?.clearance, "blocked");
    assert.match(blockedShipment?.reason ?? "", /MRL exceeded/);
    await assert.rejects(run("release-mrl-violation", { type: "release", shipment: "demo-ready" }), { code: "WORKFLOW_REJECTED" });
    await assert.rejects(run("dispatch-mrl-violation", { type: "dispatch", shipment: "demo-ready" }), { code: "WORKFLOW_REJECTED" });
    const passRevision = revision;
    const pass = await run("assess-pass", passInput);
    assert.equal(pass.workflow.shipments.find(item => item.id === "demo-ready")?.clearance, "pass");
    assert.equal((await store.run("operator-a", "farm-a", liveRequest.parse({ commandId: "assess-pass", expectedRevision: passRevision, input: passInput }))).replayed, true);
    const released = await run("release-pass", { type: "release", shipment: "demo-ready" });
    const token = released.labels.find(label => label.serial === "demo-box-02")?.token;
    const consignmentToken = released.labels.find(label => "scope" in label && label.scope === "consignment" && label.serial === "demo-ready")?.token;
    assert(token);
    assert(consignmentToken);
    assert.deepEqual(await store.publicConsignment(consignmentToken), { consignmentId: "demo-ready", status: "ready", packages: 1,
      recalled: 0, returned: 0, grams: 2000, harvestDates: ["2026-11-18", "2026-11-19"] });
    assert.deepEqual(await store.publicTrace(token), { serial: "demo-box-02", status: "ready", lot: "packed-ajwa-01", grams: 2000, harvestDates: ["2026-11-18", "2026-11-19"], packedOn: "2026-12-02", bestBefore: "2027-01-15" });
    await client.exec("RESET ROLE; UPDATE exhibition_operation_rule_sets SET retired_at = now() WHERE version = 'test-1'; SET ROLE fyp_runtime;");
    await assert.rejects(run("retired-dispatch", { type: "dispatch", shipment: "demo-ready" }), { code: "RULESET_UNAVAILABLE" });
    assert.equal(await store.publicTrace(token), null);
    await client.exec("RESET ROLE; UPDATE exhibition_operation_rule_sets SET retired_at = NULL WHERE version = 'test-1'; SET ROLE fyp_runtime;");
    clock = new Date("2026-12-04T10:00:00.000Z");
    await assert.rejects(run("stale-dispatch", { type: "dispatch", shipment: "demo-ready" }), { code: "WORKFLOW_REJECTED" });
    assert.equal(await store.publicTrace(token), null);
    clock = new Date("2026-12-02T11:00:00.000Z");
    await run("dispatch", { type: "dispatch", shipment: "demo-ready" });
    assert.equal((await store.publicTrace(token))?.status, "dispatched");
    await assert.rejects(run("replace-active", { type: "replace-label", serial: "demo-box-02", reason: "New print" }), { code: "LABEL_UNAVAILABLE" });
    await run("revoke", { type: "revoke-label", serial: "demo-box-02" });
    assert.equal(await store.publicTrace(token), null);
    const replacement = await run("replace", { type: "replace-label", serial: "demo-box-02", reason: "Damaged old print" });
    const replacementToken = replacement.labels.find(label => label.serial === "demo-box-02")?.token;
    assert(replacementToken && replacementToken !== token);
    assert.equal(await store.publicTrace(token), null);
    await run("delivery", { type: "deliver", shipment: "demo-ready", reference: "Private signed proof" });
    assert.equal((await store.publicTrace(replacementToken))?.status, "delivered");
    const returned = await run("returns", { type: "return-packages", shipment: "demo-ready", boxes: ["demo-box-02"], reason: "Transit damage" });
    assert.equal(balance(returned.workflow, "packed-ajwa-01", "return-quarantine"), 2000);
    assert.deepEqual(await store.publicTrace(replacementToken), { serial: "demo-box-02", status: "returned" });
    await assert.rejects(run("repeat-return", { type: "return-packages", shipment: "demo-ready", boxes: ["demo-box-02"], reason: "Repeated posting" }), { code: "WORKFLOW_REJECTED" });
    await run("recall", { type: "recall", lot: "field-ajwa-02" });
    assert.equal((await store.publicConsignment(consignmentToken))?.recalled, 1);
    assert.deepEqual(await store.publicTrace(replacementToken), { serial: "demo-box-02", status: "recalled" });
    await run("record-stock-count", { type: "record-count", reference: "count-01", lot: "packed-ajwa-01", location: "warehouse",
      observed: 7500, evidence: "Independent weigh-in pending" });
    const reviewCount = liveRequest.parse({ commandId: "review-stock-count", expectedRevision: revision,
      input: { type: "review-count", reference: "count-01", decision: "approve", reason: "Verified weighing sheet" } });
    await assert.rejects(store.run("operator-a", "farm-a", reviewCount), { code: "INDEPENDENT_COUNT_REVIEW_REQUIRED" });
    await assert.rejects(store.run("operator-b", "farm-a", reviewCount), { code: "SITE_FORBIDDEN" });
    const reviewed = await store.run("operator-c", "farm-a", reviewCount);
    assert.equal(balance(reviewed.workflow, "packed-ajwa-01", "warehouse"), 7500);
    assert.equal(balance(reviewed.workflow, "packed-ajwa-01", "count-loss"), 500);
    assert.equal((await store.run("operator-c", "farm-a", reviewCount)).replayed, true);
    const prepared = prepareCatalogImport({ ...referenceFixture, entries: referenceFixture.entries.map(entry =>
      entry.id === "sample-ajwa" ? { ...entry, name: "Ajwa (import rehearsal)" } : entry) });
    assert.equal(await importCatalog(db, "operator-c", "farm-a", prepared), referenceFixture.entries.length);
    assert.equal(await importCatalog(db, "operator-c", "farm-a", prepared), 0);
    const beforeImport = await store.read("operator-c", "farm-a");
    const failingBatch = prepareCatalogImport({ version: 1, importId: "failing-batch", entries: [
      { id: "would-be-added", kind: "unit", name: "Crate count", aliases: [], source: "Test" },
      { id: "duplicate", kind: "packaging", name: "Rehearsal carton", aliases: [], source: "Test" },
    ] });
    await assert.rejects(importCatalog(db, "operator-c", "farm-a", failingBatch), /already in use/);
    const afterImport = await store.read("operator-c", "farm-a");
    assert.equal(afterImport.revision, beforeImport.revision);
    assert(!afterImport.workflow.catalog?.some(item => item.id === "would-be-added"));
    const draft = await store.run("operator-d", "farm-a", liveRequest.parse({
      commandId: "handover-draft", expectedRevision: afterImport.revision,
      input: { type: "report", notes: "Await handover", treatment: "No application", cultivation: { origin: "test-origin", declaration: "none", applications: [] } },
    }), upload);
    const attached = draft.workflow.reports.at(-1)?.attachmentId;
    assert(attached);
    assert.deepEqual(Buffer.from((await store.attachment("operator-d", "farm-a", attached))!.bytes), evidenceFile);
    const withdrawn = await store.run("operator-c", "farm-a", liveRequest.parse({
      commandId: "handover-withdraw", expectedRevision: draft.revision,
      input: { type: "withdraw-report", reason: "Farmer handover" },
    }));
    assert.equal(withdrawn.workflow.reports.at(-1)?.status, "withdrawn");
    await client.exec("RESET ROLE");
    const queue = inventoryOutbox(db);
    const batches = (await db.select().from(operationInventoryOutbox)).sort((a, b) => a.revision - b.revision);
    assert(batches.length > 2);
    assert.deepEqual(batches.flatMap(item => item.envelope.movements.map(move => move.id)), afterImport.workflow.movements.map(move => move.id));
    assert.equal(await queue.next("farm-b"), null);
    const baseline = await queue.baseline("farm-a");
    assert.equal(baseline?.throughRevision, withdrawn.revision);
    assert.equal(baseline?.balances.find(item => item.lot === "packed-ajwa-01" && item.location === "warehouse")?.grams, 7500);
    const first = await queue.next("farm-a");
    assert(first);
    assert.equal(first.idempotencyKey, `fruitelligence:farm-a:${first.revision}`);
    assert.deepEqual(await queue.next("farm-a"), first);
    assert(!JSON.stringify(batches).includes("Verified weighing sheet"));
    assert(!JSON.stringify(batches).includes("Private recipient"));
    const second = batches[1];
    await assert.rejects(queue.acknowledge("farm-a", second.revision, "receipt-second"), /oldest pending/);
    assert.deepEqual(await queue.acknowledge("farm-a", first.revision, "receipt-first"), { replayed: false });
    assert.deepEqual(await queue.acknowledge("farm-a", first.revision, "receipt-first"), { replayed: true });
    await assert.rejects(queue.acknowledge("farm-a", first.revision, "different-receipt"), /different receipt/);
    assert.deepEqual(await queue.next("farm-a"), second.envelope);
    await client.exec("SET ROLE fyp_runtime");
    assert.deepEqual((await store.read("operator-a", "farm-a")).inventoryHandoff, {
      pending: batches.length - 1, acknowledged: 1, oldestPendingRevision: second.revision,
    });
    const history = await store.audit("operator-b", "farm-a");
    assert.equal(history.entries[0].revision, withdrawn.revision);
    assert.equal(history.entries[0].actor, "Reviewing supervisor");
    assert(history.nextBefore);
    assert((await store.audit("operator-b", "farm-a", history.nextBefore)).entries.every(item => item.revision < history.nextBefore!));
    await client.exec("RESET ROLE");
    await client.exec("REVOKE INSERT ON exhibition_operation_inventory_outbox FROM fyp_runtime; SET ROLE fyp_runtime;");
    const beforeFailure = await store.read("operator-a", "farm-a");
    await assert.rejects(store.run("operator-a", "farm-a", liveRequest.parse({
      commandId: "rollback-outbox-failure", expectedRevision: beforeFailure.revision,
      input: { type: "relocate", lot: "packed-ajwa-01", from: "warehouse", to: "bin-demo-dry", grams: 500, reason: "Test rollback" },
    })));
    const afterFailure = await store.read("operator-a", "farm-a");
    assert.equal(afterFailure.revision, beforeFailure.revision);
    assert.deepEqual(afterFailure.workflow.movements, beforeFailure.workflow.movements);
    assert(!(await db.select().from(operationEvents)).some(event => event.commandId === "rollback-outbox-failure"));
    await client.exec("RESET ROLE");
    await publishReviewedRules(db, { ...rules, version: "test-2" }, "test-1");
    const published = await db.select().from(operationRuleSets);
    const previousRules = published.find(item => item.version === "test-1");
    assert(previousRules?.retiredAt && previousRules.supersededBy === "test-2");
    assert.equal(published.find(item => item.version === "test-2")?.retiredAt, null);
    console.log("PASS: atomic outbox produces one private-field-filtered batch per stock change and supports ordered idempotent acknowledgements.");
    console.log("PASS: distinct supervisor count approval, catalog import replay and whole-batch rollback.");
    console.log("PASS: migrations, site membership, writer roles, synthetic evaluation rejection, event idempotency, stale writes and concurrent stock allocation.");
    console.log("PASS: server assessment, shipment documents, release gate, label rotation, public projection, delivery, returned stock and recall.");
  } finally { await client.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
