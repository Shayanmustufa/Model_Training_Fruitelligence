import assert from "node:assert/strict";
import { CollectionError, guestTokenHash, normalizeEmail, predictionForStorage, profileResponse, readProfileInput, retentionCutoff, scanMetadata } from "../src/lib/collection/validation";

const input = readProfileInput({ country: "Pakistan", raw_answers: {
  diabetes: "yes", hypertension: "no", anemia: "not_sure", constipation: null,
} });
assert.deepEqual([input.diabetes, input.hypertension, input.anemia, input.constipation, input.weightManagement], ["yes", "no", "not_sure", null, null]);
assert.deepEqual(profileResponse(input, true, true).raw_answers, {
  diabetes: "yes", hypertension: "no", anemia: "not_sure", constipation: null, weight_management: null,
});
assert.equal(profileResponse(input, false, false).saved, false);
assert.throws(() => readProfileInput({ diabetes: true }), CollectionError);
assert.throws(() => readProfileInput({ raw_answers: { diabetes: "maybe" } }), CollectionError);
assert.equal(normalizeEmail("  TEST@Example.COM "), "test@example.com");
assert.throws(() => normalizeEmail("bad@invalid"), CollectionError);

const form = new FormData();
assert.equal(scanMetadata(form), null); // Automatic live inference excludes storage.
form.set("request_id", "74000000-0000-4000-8000-000000000001");
form.set("capture_mode", "camera");
assert.deepEqual(scanMetadata(form), { requestId: "74000000-0000-4000-8000-000000000001", captureMode: "camera" });
form.set("storage_consent", "false");
assert.equal(scanMetadata(form), null); // Session-only visitor overrides an old guest cookie.
form.set("storage_consent", "true");
form.set("request_id", "invalid");
assert.throws(() => scanMetadata(form), CollectionError);

assert.deepEqual(predictionForStorage({ is_date: true, variety: "Ajwa", confidence: 93 }), {
  outcome: "accepted", fruitType: "date", variety: "Ajwa", confidence: 93,
});
assert.deepEqual(predictionForStorage({ is_date: false, variety: null, confidence: 0 }), {
  outcome: "unrecognized", fruitType: "unknown", variety: null, confidence: 0,
});
assert.equal(predictionForStorage({ error: "upstream_failed" }), null);
assert.equal(predictionForStorage({ detail: "transport_failure" }), null);
assert.equal(guestTokenHash("test").length, 64);
assert.equal(retentionCutoff(new Date("2026-11-09T00:00:00.000Z")).toISOString(), "2026-05-13T00:00:00.000Z");
console.log("Phase 9 collection validation checks passed.");
