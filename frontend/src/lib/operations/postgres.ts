import { randomBytes } from "node:crypto";
import { and, desc, eq, isNotNull, isNull, lt, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { operationAssignments, operationAttachments, operationConsignmentTokens, operationEvents, operationInventoryOutbox, operationRuleSets, operationSites, operationTraceTokens } from "../db/operations-schema";
import { user } from "../db/auth-schema";
import type { OperationAuditPage } from "./audit";
import { inventoryEnvelope, type InventoryHandoff } from "./inventory-envelope";
import { canOperate, type OperationAction } from "./permissions";
import type { LiveCommand, LiveRequest } from "./live-contract";
import { evidenceForMarket, reviewedRules } from "./assurance-contract";
import { evaluateClearance } from "./compliance";
import { acceptsAttachment, applyCommand, assignedShipment, currentFieldReport, latestFieldReport, packageContents, packageLineage, shipmentRoots, type Workflow } from "./workflow";

export class OperationsError extends Error {
  constructor(readonly code: string, readonly status: number, message = code) { super(message); }
}

type Db = PgDatabase<PgQueryResultHKT>;
export type DocumentUpload = { bytes: Buffer; sha256: string; mediaType: string };
export const publicTraceToken = /^[A-Za-z0-9_-]{43}$/;

async function availableRules(db: Pick<Db, "select">, version: string, at: Date) {
  const [row] = await db.select().from(operationRuleSets).where(eq(operationRuleSets.version, version));
  if (row?.retiredAt && row.supersededBy)
    throw new OperationsError("RULESET_UNAVAILABLE", 422, `This rule version was replaced by ${row.supersededBy}. Reassess using an active version.`);
  if (!row || row.publishedAt > at || row.retiredAt) throw new OperationsError("RULESET_UNAVAILABLE", 422, "Select a published, active rule version.");
  const parsed = reviewedRules.safeParse(row.rules);
  if (!parsed.success || parsed.data.version !== version) throw new OperationsError("RULESET_INVALID", 422, "The rule version needs review.");
  return parsed.data;
}

async function labels(db: Pick<Db, "select">, siteId: string) {
  const packages = await db.select({ serial: operationTraceTokens.packageSerial, token: operationTraceTokens.token })
    .from(operationTraceTokens).where(and(eq(operationTraceTokens.siteId, siteId), isNull(operationTraceTokens.revokedAt)));
  const consignments = await db.select({ serial: operationConsignmentTokens.consignmentId, token: operationConsignmentTokens.token })
    .from(operationConsignmentTokens).where(and(eq(operationConsignmentTokens.siteId, siteId), isNull(operationConsignmentTokens.revokedAt)));
  return [...packages, ...consignments.map(label => ({ ...label, scope: "consignment" as const }))];
}

async function inventoryHandoff(db: Pick<Db, "select">, siteId: string): Promise<InventoryHandoff> {
  const table = operationInventoryOutbox;
  const [row] = await db.select({
    pending: sql<number>`count(${table.revision}) filter (where ${table.acknowledgedAt} is null)`.mapWith(Number),
    acknowledged: sql<number>`count(${table.acknowledgedAt})`.mapWith(Number),
    oldestPendingRevision: sql<number | null>`min(${table.revision}) filter (where ${table.acknowledgedAt} is null)`,
  }).from(table).where(eq(table.siteId, siteId));
  return row;
}

async function visibleReady(db: Pick<Db, "select">, shipment: { assessment?: { resolution: string; entryDate: string; ruleVersion: string } }, at: Date) {
  if (shipment.assessment?.resolution !== "pass" || shipment.assessment.entryDate < at.toISOString().slice(0, 10)) return false;
  try { await availableRules(db, shipment.assessment.ruleVersion, at); }
  catch (error) { if (error instanceof OperationsError) return false; throw error; }
  return true;
}

async function buildCommand(db: Pick<Db, "select">, snapshot: Workflow, request: LiveRequest, at: Date): Promise<LiveCommand> {
  const { input } = request;
  const date = at.toISOString().slice(0, 10);
  const stamp = { id: request.commandId, at: at.toISOString() };
  if ((input.type === "pack" || input.type === "pack-mixed") &&
    (input.type === "pack" ? [input.lot] : input.contents.map(item => item.lot)).some(id =>
      snapshot.lots.find(lot => lot.id === id)?.quality?.decision !== "pass")) {
    throw new OperationsError("QUALITY_RELEASE_REQUIRED", 422, "Quality review must release this lot before packing.");
  }
  if (input.type === "assess") {
    const shipment = snapshot.shipments.find(item => item.id === input.shipment);
    if (!shipment) throw new OperationsError("SHIPMENT_NOT_FOUND", 404);
    const evidence = input.evidence;
    if (evidence.commodity !== "dates") throw new OperationsError("EVIDENCE_COMMODITY_MISMATCH", 422, "Use the dates commodity code for this workspace.");
    const rules = await availableRules(db, evidence.ruleVersion, at);
    const shippedLots = [...new Set(snapshot.packages.filter(box => shipment.boxes.includes(box.serial)).flatMap(box => packageContents(box).map(item => item.lot)))];
    const roots = shipmentRoots(snapshot, shipment);
    if (evidence.harvests.some(harvest => !roots.some(root => root.id === harvest.lot)) ||
      evidence.samples.some(sample => !shippedLots.includes(sample.lot))) {
      throw new OperationsError("EVIDENCE_SCOPE_MISMATCH", 422, "Use evidence for the harvest and processed lots in this consignment.");
    }
    const decision = evaluateClearance(rules, {
      market: shipment.destination, commodity: evidence.commodity, entryDate: evidence.entryDate, assessmentDate: date,
      ...evidenceForMarket(rules, shipment.destination, {
        ...evidence,
        documents: shipment.documents ? shipment.documents
          .filter(document => !document.expiresOn || document.expiresOn >= evidence.entryDate)
          .map(document => ({ code: document.code, evidence: document.reference })) : evidence.documents,
      }), shippedLots,
      harvests: roots.map(lot => {
        const submitted = evidence.harvests.find(item => item.lot === lot.id);
        const source = snapshot.reports[(lot.reportRevision ?? 0) - 1];
        const cultivation = source?.status === "approved" ? source.cultivation : undefined;
        const approvedApplications = cultivation?.applications ?? [];
        const key = (item: { substance: string; appliedOn: string }) => `${item.substance}\u0000${item.appliedOn}`;
        const keys = (applications: { substance: string; appliedOn: string }[]) => JSON.stringify(applications.map(key).sort());
        const matches = !!cultivation && submitted?.origin === cultivation.origin && keys(submitted.applications) === keys(approvedApplications);
        return {
          lot: lot.id, harvestedOn: lot.date, origin: cultivation?.origin ?? "",
          declaration: currentFieldReport(snapshot, lot.cycleId)?.status === "approved" && matches ? submitted.declaration : "missing",
          applications: approvedApplications.map(record => ({
            substance: record.substance,
            appliedOn: record.appliedOn,
            restrictionsVerified: matches && submitted.applications.filter(item => key(item) === key(record)).every(item => item.restrictionsVerified),
          })),
        };
      }),
      samples: evidence.samples.map(sample => ({
        ...sample,
        representative: sample.representative && sample.sampledOn >= (snapshot.lots.find(lot => lot.id === sample.lot)?.date.slice(0, 10) ?? "9999"),
      })),
    });
    return { ...input, ...stamp, decision };
  }
  if (input.type === "release" || input.type === "dispatch") {
    const shipment = snapshot.shipments.find(item => item.id === input.shipment);
    if (shipment?.assessment?.resolution !== "pass" || shipment.assessment.entryDate < date) {
      throw new OperationsError("WORKFLOW_REJECTED", 422, "A current passing server assessment is required.");
    }
    if (!shipment.boxes.every(serial => {
      const box = snapshot.packages.find(item => item.serial === serial);
      return box && packageContents(box).every(item => snapshot.lots.find(lot => lot.id === item.lot)?.quality?.decision === "pass");
    })) throw new OperationsError("QUALITY_RELEASE_REQUIRED", 422, "Every package needs a lot with a recorded quality release.");
    if (snapshot.packages.some(box => shipment.boxes.includes(box.serial) && box.packing?.bestBefore &&
      box.packing.bestBefore < shipment.assessment!.entryDate))
      throw new OperationsError("PACKAGE_DATE_EXPIRED", 422, "The best-before date precedes the assessed shipment entry date.");
    if (!shipment.shipping || shipment.shipping.dispatchDate > shipment.assessment.entryDate ||
      (input.type === "release" ? shipment.shipping.dispatchDate < date : shipment.shipping.dispatchDate > date)) {
      throw new OperationsError("SHIPPING_DETAILS_REQUIRED", 422, "Set complete shipping details and a dispatch date within the assessed window.");
    }
    const rules = await availableRules(db, shipment.assessment.ruleVersion, at);
    if (rules.reviewBy < date) throw new OperationsError("RULESET_UNAVAILABLE", 422, "The rule version is past its review date.");
  }
  return { ...input, ...stamp };
}

async function authorize(db: Pick<Db, "select">, userId: string, siteId: string, action: OperationAction) {
  const assignments = await db.select({ siteId: operationAssignments.siteId, role: operationAssignments.role })
    .from(operationAssignments)
    .where(and(eq(operationAssignments.userId, userId), eq(operationAssignments.siteId, siteId)));
  if (!canOperate({ userId, assignments }, action, [siteId])) throw new OperationsError("SITE_FORBIDDEN", 403);
  return assignments.map(assignment => assignment.role);
}

export function operationStore<TQuery extends PgQueryResultHKT, TSchema extends Record<string, unknown>>(
  db: PgDatabase<TQuery, TSchema>, now = () => new Date(),
) {
  return {
    async sites(userId: string) {
      return db.selectDistinct({ id: operationSites.id, name: operationSites.name })
        .from(operationSites).innerJoin(operationAssignments, eq(operationSites.id, operationAssignments.siteId))
        .where(eq(operationAssignments.userId, userId)).orderBy(operationSites.name, operationSites.id);
    },
    async read(userId: string, siteId: string) {
      const roles = await authorize(db, userId, siteId, "read");
      const [site] = await db.select().from(operationSites).where(eq(operationSites.id, siteId));
      if (!site) throw new OperationsError("SITE_FORBIDDEN", 403);
      return { id: site.id, name: site.name, revision: site.revision, workflow: { ...site.snapshot, events: [] },
        labels: await labels(db, siteId), inventoryHandoff: await inventoryHandoff(db, siteId), roles };
    },
    async attachment(userId: string, siteId: string, id: string) {
      const roles = await authorize(db, userId, siteId, "read");
      const canReview = roles.some(role => canOperate({ userId, assignments: [{ siteId, role }] }, "read-attachment", [siteId]));
      if (!canReview && !roles.includes("farmer")) throw new OperationsError("SITE_FORBIDDEN", 403);
      const [file] = await db.select({ mediaType: operationAttachments.mediaType, bytes: operationAttachments.bytes })
        .from(operationAttachments).innerJoin(operationEvents, and(
          eq(operationAttachments.siteId, operationEvents.siteId), eq(operationAttachments.revision, operationEvents.revision),
        )).where(and(
          eq(operationAttachments.siteId, siteId), eq(operationAttachments.id, id),
          canReview ? undefined : and(eq(operationEvents.actorId, userId), sql`${operationEvents.command}->>'type' = 'report'`),
        ));
      return file ?? null;
    },
    async audit(userId: string, siteId: string, before?: number): Promise<OperationAuditPage> {
      await authorize(db, userId, siteId, "read-audit");
      const pageSize = 25;
      const { command } = operationEvents;
      const rows = await db.select({
        revision: operationEvents.revision,
        actor: user.name,
        recordedAt: operationEvents.recordedAt,
        type: sql<string>`${command}->>'type'`,
        target: sql<string | null>`coalesce(
          ${command}->>'shipment', ${command}->>'serial', ${command}->>'lot', ${command}->>'run',
          ${command}->>'cycleId', ${command}->>'plotId', ${command}->>'transferRef',
          ${command}->'transfer'->>'reference', ${command}->>'entryId',
          ${command}->'entry'->>'id', ${command}->'facility'->>'id', ${command}->'bin'->>'id'
        )`,
      }).from(operationEvents).leftJoin(user, eq(operationEvents.actorId, user.id))
        .where(and(eq(operationEvents.siteId, siteId), before === undefined ? undefined : lt(operationEvents.revision, before)))
        .orderBy(desc(operationEvents.revision)).limit(pageSize + 1);
      const entries = rows.slice(0, pageSize).map(row => ({ ...row, recordedAt: row.recordedAt.toISOString() }));
      return { entries, nextBefore: rows.length > pageSize ? entries[entries.length - 1].revision : null };
    },
    async run(userId: string, siteId: string, request: LiveRequest, upload?: DocumentUpload) {
      return db.transaction(async tx => {
        await authorize(tx, userId, siteId, "read");
        const [site] = await tx.select().from(operationSites).where(eq(operationSites.id, siteId)).for("update");
        if (!site) throw new OperationsError("SITE_FORBIDDEN", 403);
        await authorize(tx, userId, siteId, request.input.type);
        if (upload && !acceptsAttachment(request.input.type))
          throw new OperationsError("INVALID_ATTACHMENT", 400);
        const [prior] = await tx.select({ actor: operationEvents.actorId, command: operationEvents.command })
          .from(operationEvents).where(and(eq(operationEvents.siteId, siteId), eq(operationEvents.commandId, request.commandId)));
        if (prior) {
          const { id, at, ...previousInput } = prior.command;
          void id;
          void at;
          const comparable = previousInput.type === "assess" ?
            { type: previousInput.type, shipment: previousInput.shipment, evidence: previousInput.evidence } : previousInput;
          if (prior.actor !== userId || stableJson(comparable) !== stableJson(request.input))
            throw new OperationsError("COMMAND_ID_CONFLICT", 409);
          if (acceptsAttachment(request.input.type)) {
            const [saved] = await tx.select({ sha256: operationAttachments.sha256 }).from(operationAttachments)
              .where(and(eq(operationAttachments.siteId, siteId), eq(operationAttachments.id, request.commandId)));
            if (saved?.sha256 !== upload?.sha256) throw new OperationsError("COMMAND_ID_CONFLICT", 409);
          }
          return { revision: site.revision, workflow: { ...site.snapshot, events: [] }, labels: await labels(tx, siteId),
            inventoryHandoff: await inventoryHandoff(tx, siteId), replayed: true };
        }
        if (site.revision !== request.expectedRevision) throw new OperationsError("REVISION_CONFLICT", 409);
        const latestReport = latestFieldReport(site.snapshot, "cycleId" in request.input ? request.input.cycleId : undefined);
        if ((request.input.type === "report" || request.input.type === "submit") &&
          (latestReport?.status === "draft" || (request.input.type === "report" && latestReport?.status === "changes-requested"))) {
          const [author] = latestReport.commandId ? await tx.select({ actor: operationEvents.actorId }).from(operationEvents)
            .where(and(eq(operationEvents.siteId, siteId), eq(operationEvents.commandId, latestReport.commandId))) : [];
          if (author?.actor !== userId && (latestReport.commandId || request.input.type === "submit")) {
            throw new OperationsError("REPORT_OWNER_REQUIRED", 403, "Only the original farmer may revise or submit this field report.");
          }
        }
        if (request.input.type === "review-count") {
          const reference = request.input.reference;
          const count = site.snapshot.stockCounts?.find(item => item.reference === reference);
          if (count?.status === "pending") {
            const [record] = await tx.select({ actor: operationEvents.actorId }).from(operationEvents)
              .where(and(eq(operationEvents.siteId, siteId), eq(operationEvents.commandId, count.commandId)));
            if (!record || record.actor === userId) throw new OperationsError("INDEPENDENT_COUNT_REVIEW_REQUIRED", 403, "A different authorized supervisor must review this count.");
          }
        }
        const at = now();
        const command = await buildCommand(tx, { ...site.snapshot, events: [] }, request, at);
        let next;
        try { next = applyCommand({ ...site.snapshot, events: [] }, command); }
        catch (error) { throw new OperationsError("WORKFLOW_REJECTED", 422, error instanceof Error ? error.message : "Invalid operation"); }
        const { events, ...snapshot } = next;
        void events;
        const revision = site.revision + 1;
        if (upload && command.type === "shipment-document") {
          const shipment = snapshot.shipments.find(item => item.id === command.shipment);
          if (!shipment?.documents) throw new OperationsError("INVALID_ATTACHMENT", 400);
          shipment.documents = shipment.documents.map(document => document.code === command.document.code ?
            { ...document, attachmentId: command.id } : document);
        }
        if (upload && command.type === "report") {
          const report = snapshot.reports.at(-1);
          if (report?.commandId !== command.id) throw new OperationsError("INVALID_ATTACHMENT", 400);
          report.attachmentId = command.id;
        }
        if (upload && command.type === "review-quality") {
          const review = snapshot.lots.find(item => item.id === command.lot)?.quality;
          if (!review) throw new OperationsError("INVALID_ATTACHMENT", 400);
          review.attachmentId = command.id;
        }
        if (upload && command.type === "assess") {
          const assessment = snapshot.shipments.find(item => item.id === command.shipment)?.assessment;
          if (!assessment) throw new OperationsError("INVALID_ATTACHMENT", 400);
          assessment.attachmentId = command.id;
        }
        if (command.type === "release") {
          const shipment = snapshot.shipments.find(item => item.id === command.shipment)!;
          await tx.insert(operationTraceTokens).values(shipment.boxes.map(packageSerial => ({
            siteId, packageSerial, token: randomBytes(32).toString("base64url"), issuedAt: at,
          }))).onConflictDoNothing({ target: [operationTraceTokens.siteId, operationTraceTokens.packageSerial] });
          await tx.insert(operationConsignmentTokens).values({
            siteId, consignmentId: shipment.id, token: randomBytes(32).toString("base64url"), issuedAt: at,
          }).onConflictDoNothing({ target: [operationConsignmentTokens.siteId, operationConsignmentTokens.consignmentId] });
        }
        if ((command.type === "revoke-label" || command.type === "replace-label") && command.scope === "consignment") {
          const revoke = command.type === "revoke-label";
          const tokens = operationConsignmentTokens;
          const changed = await tx.update(tokens).set(revoke ? { revokedAt: at } : {
            token: randomBytes(32).toString("base64url"), issuedAt: at, revokedAt: null,
          }).where(and(eq(tokens.siteId, siteId), eq(tokens.consignmentId, command.serial),
            revoke ? isNull(tokens.revokedAt) : isNotNull(tokens.revokedAt))).returning({ serial: tokens.consignmentId });
          if (!changed.length && !revoke) {
            const issued = await tx.insert(tokens).values({
              siteId, consignmentId: command.serial, token: randomBytes(32).toString("base64url"), issuedAt: at,
            }).onConflictDoNothing({ target: [tokens.siteId, tokens.consignmentId] }).returning({ serial: tokens.consignmentId });
            changed.push(...issued);
          }
          if (!changed.length) throw new OperationsError("LABEL_UNAVAILABLE", 422, "Use an active label to revoke or a revoked label to replace.");
        }
        if (command.type === "revoke-label" && !command.scope) {
          const revoked = await tx.update(operationTraceTokens).set({ revokedAt: at })
            .where(and(eq(operationTraceTokens.siteId, siteId), eq(operationTraceTokens.packageSerial, command.serial), isNull(operationTraceTokens.revokedAt)))
            .returning({ serial: operationTraceTokens.packageSerial });
          if (!revoked.length) throw new OperationsError("LABEL_UNAVAILABLE", 422, "The package has no active trace label.");
        }
        if (command.type === "replace-label" && !command.scope) {
          const replaced = await tx.update(operationTraceTokens)
            .set({ token: randomBytes(32).toString("base64url"), issuedAt: at, revokedAt: null })
            .where(and(eq(operationTraceTokens.siteId, siteId), eq(operationTraceTokens.packageSerial, command.serial), isNotNull(operationTraceTokens.revokedAt)))
            .returning({ serial: operationTraceTokens.packageSerial });
          if (!replaced.length) throw new OperationsError("LABEL_UNAVAILABLE", 422, "Revoke the current trace label before issuing a replacement.");
        }
        await tx.insert(operationEvents).values({ siteId, revision, commandId: request.commandId, actorId: userId, command });
        if (upload) await tx.insert(operationAttachments).values({ ...upload, siteId, revision, id: command.id });
        const movements = snapshot.movements.slice(site.snapshot.movements.length);
        if (movements.length) await tx.insert(operationInventoryOutbox).values({
          siteId, revision, envelope: inventoryEnvelope(siteId, revision, command, movements),
        });
        await tx.update(operationSites).set({ revision, snapshot }).where(eq(operationSites.id, siteId));
        return { revision, workflow: { ...snapshot, events: [] }, labels: await labels(tx, siteId),
          inventoryHandoff: await inventoryHandoff(tx, siteId), replayed: false };
      });
    },
    async publicConsignment(token: string) {
      if (!publicTraceToken.test(token)) return null;
      const [row] = await db.select({ consignmentId: operationConsignmentTokens.consignmentId, snapshot: operationSites.snapshot })
        .from(operationConsignmentTokens).innerJoin(operationSites, eq(operationConsignmentTokens.siteId, operationSites.id))
        .where(and(eq(operationConsignmentTokens.token, token), isNull(operationConsignmentTokens.revokedAt)));
      if (!row) return null;
      const shipment = row.snapshot.shipments.find(item => item.id === row.consignmentId);
      if (!shipment || shipment.state === "cancelled" || shipment.state === "draft") return null;
      const boxes = row.snapshot.packages.filter(box => shipment.boxes.includes(box.serial));
      const recalled = boxes.filter(box => box.recalled).length;
      if (shipment.state === "ready" && !recalled && !await visibleReady(db, shipment, now())) return null;
      const roots = shipmentRoots({ ...row.snapshot, events: [] }, shipment);
      return {
        consignmentId: shipment.id, status: shipment.state, packages: boxes.length, recalled,
        returned: boxes.filter(box => box.returnedAt).length,
        grams: boxes.reduce((sum, box) => sum + box.grams, 0),
        harvestDates: [...new Set(roots.map(lot => lot.date))].sort(),
      };
    },
    async publicTrace(token: string) {
      if (!publicTraceToken.test(token)) return null;
      const [row] = await db.select({ serial: operationTraceTokens.packageSerial, snapshot: operationSites.snapshot })
        .from(operationTraceTokens).innerJoin(operationSites, eq(operationTraceTokens.siteId, operationSites.id))
        .where(and(eq(operationTraceTokens.token, token), isNull(operationTraceTokens.revokedAt)));
      if (!row) return null;
      const box = row.snapshot.packages.find(item => item.serial === row.serial);
      if (!box) return null;
      if (box.recalled) return { serial: box.serial, status: "recalled" as const };
      if (box.returnedAt) return { serial: box.serial, status: "returned" as const };
      const shipment = assignedShipment({ ...row.snapshot, events: [] }, box.serial);
      if (!shipment || shipment.state === "draft" || shipment.state === "cancelled" || shipment.state === "returned") return null;
      if (shipment.state === "ready" && !await visibleReady(db, shipment, now())) return null;
      const lineage = new Set(packageLineage({ ...row.snapshot, events: [] }, box));
      const harvests = row.snapshot.lots.filter(lot => lineage.has(lot.id) && !lot.parents.length);
      const varieties = [...new Set(harvests.flatMap(lot => {
        const cycle = row.snapshot.cycles?.find(item => item.id === lot.cycleId);
        return cycle ? [cycle.varietyName] : [];
      }))].sort();
      return {
        serial: box.serial, status: shipment.state, grams: box.grams,
        ...(box.contents ? { lots: box.contents.map(item => item.lot) } : { lot: box.lot }),
        harvestDates: [...new Set(harvests.map(lot => lot.date))].sort(),
        ...(varieties.length ? { varieties } : {}),
        ...(box.packing ? { packedOn: box.packing.packedAt.slice(0, 10), bestBefore: box.packing.bestBefore } : {}),
      };
    },
  };
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([key, child]) => `${JSON.stringify(key)}:${stableJson(child)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}
