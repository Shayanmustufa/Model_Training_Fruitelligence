# Shared Model demo plan

**Status:** Phase 1 implemented locally. Phase 2 remains proposed. The new
`0008` migration has not been applied to production, and revision 12's current
Neon row has not been verified in this session.

## Diagnosis

The browser draft is in IndexedDB, but submitted revisions are stored in Neon.
`WorkbenchModelDemo` requests the server's submission list and shows only rows
with `status=received` and `receivedAt` set. Candidate status and inference are
then requested for the selected submission. The candidate receiver also maintains
one active pointer *per submission*, so different submissions can have different
demo classifiers.

The local receipt for submission `2cf70318-2182-4b19-8064-42ff93ed0add`
(revision 12) says `received=true`, `source=verified_neon_read_only_export`, and
`websiteReceipt=false`. This proves local export, not website acknowledgment. The
Neon row's current status still needs to be checked; a missing server receipt is
the likely reason revision 12 is absent. Training work itself is not recorded as
model readiness in the website. An older received revision can therefore be the
only option even while revision 12 is being trained. This is not caused by the
current device's draft cache.

## Phase 1 — Reconcile submission and training visibility

1. Check revision 12's Neon row by submission ID: owner, status, `received_at`,
   expiry and payload retention. Check the authenticated connector's receipt
   history without changing the row based on the local `receipt.json` alone.
2. If the cloud bytes remain, complete the existing authenticated connector
   download/verification/receipt path. If they have expired, require a fresh
   submission. Do not mark a manual export as a verified connector receipt.
3. Show all relevant submitted revisions in a server-backed activity list with
   distinct `queued`, `downloading`, `received`, `training`, and `model ready`
   information. Record training progress as a separate server-side job/status
   field or table; keep training progress independent of dataset delivery status.
   Display revision 12 as pending even before a model is publishable, and keep
   import disabled until its binding is verified.

**Acceptance:** Refreshing or opening another device shows the same submitted
revision and delivery/training state for the same administrator account.

Phase 1 implementation adds a server-backed training status independent of
dataset delivery. An administrator explicitly records start, completion or
failure; the website does not infer actual training from the 45-minute estimate.
The Model demo shows all owner submissions in its activity panel and keeps
import/classification restricted to website-confirmed `received` submissions.
Apply migration `0008` before deploying this code. Then query revision 12's
Neon submission row and use the normal connector receipt flow if its bytes are
still available. A local read-only export is not proof of website receipt.

## Phase 2 — One shared active classifier

1. Keep each imported artifact bound to its immutable submission, revision,
   manifest hash and ordered classes. Add a single durable, global active-model
   pointer in the candidate service. On successful validated publication, atomically
   replace that pointer; on failure, retain the prior model. Migrate existing
   per-submission active models by explicitly choosing one current model once.
2. Add authenticated admin endpoints for global model status and classification.
   Resolve the active model on the server for every request, return its model ID
   and source revision, and reject a classification if activation changes between
   the status read and inference. Keep import/receipt checks on the originating
   submission; allow authorized administrators to read the same active model
   regardless of which device or draft they use.
3. Replace the Model demo's submission selector with one shared active-model card
   and classifier. Show its source revision and classes, plus a separate pending
   training/submission panel. Poll the global status with no-store responses and
   clear prior predictions when the model ID changes. A revision being trained
   must not displace the currently working classifier.

**Acceptance:** Two browsers/devices show the same active model ID and predictions;
publishing revision 12 promotes it for both, while failed publication leaves the
previous model usable. Existing public classifiers remain unchanged. Hosted use
requires the website to reach the persistent candidate service over its configured
secure origin; `localhost` on Vercel cannot reach the local PC.
