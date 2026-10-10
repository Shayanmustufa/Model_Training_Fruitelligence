/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Node CommonJS regression harness. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../src/lib/liveClassification.ts'), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const context = { exports: {}, process: { env: { NODE_ENV: 'production' } }, AbortController, performance };
vm.runInNewContext(code, context);
const { LiveClassificationController, LIVE_CLASSIFICATION_SETTINGS, centeredCoverCrop } = context.exports;
const box = (x1 = 10, y1 = 10, x2 = 100, y2 = 100) => ({ x1, y1, x2, y2, confidence: .9, label: 'date' });
const frame = { blob: new Blob(['test']), width: 100, height: 100 };
const result = (variety = 'Ajwa', confidence = 85, rival = 10) => ({ variety, confidence, all_probabilities: { [variety]: confidence, other: rival }, is_date: true });
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
function deferred() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
function harness({ slowEncode = false, ignoreAbort = false } = {}) {
  let now = 0, id = 0, inRequest = 0, maxRequests = 0, inEncode = 0, maxEncodes = 0;
  const timers = new Map(), encodes = [], requests = [], published = [], retrying = [], starts = [];
  const schedule = (fn, ms) => { timers.set(++id, { fn, at: now + ms }); return id; };
  const owner = new LiveClassificationController({
    now: () => now, schedule, unschedule: key => timers.delete(key), canCapture: () => true,
    capture: async target => {
      starts.push({ at: now, target }); inEncode++; maxEncodes = Math.max(maxEncodes, inEncode);
      try { if (!slowEncode) return frame; const pending = deferred(); encodes.push(pending); return await pending.promise; }
      finally { inEncode--; }
    },
    request: async (encoded, signal) => {
      inRequest++; maxRequests = Math.max(maxRequests, inRequest);
      const pending = deferred(); requests.push({ ...pending, signal });
      if (!ignoreAbort) signal.addEventListener('abort', () => pending.reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true });
      try { return { data: await pending.promise, serverTiming: 'inference;dur=32' }; }
      finally { inRequest--; }
    },
    publish: value => published.push(value), retrying: value => retrying.push(value),
  }, LIVE_CLASSIFICATION_SETTINGS);
  async function advance(ms = 0) {
    const until = now + ms;
    while (true) {
      const next = [...timers].filter(([, value]) => value.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      now = next[1].at; timers.delete(next[0]); next[1].fn(); await flush();
    }
    now = until; await flush();
  }
  return { owner, advance, encodes, requests, published, retrying, starts,
    overlaps: () => ({ maxRequests, maxEncodes }) };
}
(async () => {
  const region = centeredCoverCrop(box(0, 0, 480, 1080), 1920, 1080, 480, 1080, 0);
  assert.equal(region.x, 720); assert.equal(region.width, 480); assert.equal(region.height, 1080);
  const edge = centeredCoverCrop(box(0, 0, 1920, 1080), 1920, 1080, 1920, 1080, .1);
  assert.equal(edge.x, 0); assert.equal(edge.width, 1920); assert.equal(edge.height, 1080);
  assert.equal(centeredCoverCrop(box(), 0, 1080, 480, 1080), null);
  const portrait = centeredCoverCrop(box(0, 0, 1920, 480), 1080, 1920, 1920, 480, 0);
  assert.equal(portrait.x, 0); assert.equal(portrait.width, 1080);
  assert.ok(Math.abs(portrait.y - 825) <= 1); assert.ok(Math.abs(portrait.height - 270) <= 1);
  const paddedEdge = centeredCoverCrop(box(0, 0, 100, 100), 640, 640, 640, 640, .1);
  assert.equal(paddedEdge.x, 0); assert.equal(paddedEdge.width, 110);
  assert.equal(paddedEdge.y, 0); assert.equal(paddedEdge.height, 110);
  const panelSource = fs.readFileSync(path.join(__dirname, '../src/components/sections/LiveDemoPanel.tsx'), 'utf8');
  const panel = ts.transpileModule(panelSource, { reportDiagnostics: true, compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } });
  assert.equal(panel.diagnostics.filter(item => item.category === ts.DiagnosticCategory.Error).length, 0, 'panel parses');
  const slow = harness({ slowEncode: true }); slow.owner.start();
  await slow.advance(1000); assert.equal(slow.encodes.length, 0, 'healthy no box does not capture whole scene');
  slow.owner.setTarget(box(), false); await slow.advance();
  await slow.advance(2000); assert.equal(slow.encodes.length, 1, 'encoding owns the busy slot');
  slow.owner.setTarget(null, false); slow.encodes[0].resolve(frame); await flush();
  assert.equal(slow.requests.length, 0, 'loss while encoding discards before upload');
  slow.owner.setTarget(box(), false); await slow.advance(); slow.encodes[1].resolve(frame); await flush();
  slow.owner.stop(); slow.owner.start(); slow.owner.setTarget(box(), false); await flush(); await slow.advance();
  assert.equal(slow.requests[0].signal.aborted, true);
  assert.equal(slow.overlaps().maxEncodes, 1); slow.owner.stop();
  const stale = harness({ ignoreAbort: true }); stale.owner.setTarget(box(), false); stale.owner.start(); await stale.advance();
  stale.owner.setTarget(box(300, 300, 400, 400), false); // IoU zero replaces target.
  stale.requests[0].resolve(result()); await flush();
  assert.ok(stale.published.every(value => value === null), 'old generation response never commits');
  await stale.advance(500); assert.equal(stale.requests.length, 2);
  stale.requests[1].resolve(result('Amber')); await flush(); assert.equal(stale.published.at(-1).variety, 'Amber');
  stale.owner.stop();
  const lifecycle = harness({ ignoreAbort: true }); lifecycle.owner.setTarget(box(), false); lifecycle.owner.start(); await lifecycle.advance();
  lifecycle.owner.stop(); lifecycle.owner.start(); lifecycle.owner.setTarget(box(), false);
  lifecycle.requests[0].resolve(result()); await flush();
  assert.ok(lifecycle.published.every(value => value === null), 'response from old lifecycle ignored after re-entry'); lifecycle.owner.stop();
  const confirmation = harness(); confirmation.owner.setTarget(box(), false); confirmation.owner.start(); await confirmation.advance();
  confirmation.requests[0].resolve(result('Ajwa', 70, 50)); await flush();
  assert.ok(confirmation.published.every(value => value === null), 'weak prediction needs confirmation');
  await confirmation.advance(500); confirmation.requests[1].resolve(result('Ajwa', 70, 50)); await flush();
  assert.equal(confirmation.published.at(-1).variety, 'Ajwa');
  await confirmation.advance(500); confirmation.requests[2].resolve(result('Amber', 70, 50)); await flush();
  assert.equal(confirmation.published.at(-1), null, 'changed proposal clears old class immediately');
  await confirmation.advance(500); confirmation.requests[3].resolve({ ...result(), is_date: false }); await flush();
  assert.equal(confirmation.published.at(-1), null); assert.equal(confirmation.retrying.at(-1), true);
  confirmation.owner.stop();
  const alternating = harness(); alternating.owner.setTarget(box(), false); alternating.owner.start(); await alternating.advance();
  for (let i = 0; i < 3; i++) {
    alternating.requests[i].resolve(result(i % 2 ? 'Amber' : 'Ajwa', 70, 50)); await flush();
    assert.ok(alternating.published.every(value => value === null), 'alternating weak proposals cannot confirm');
    await alternating.advance(500);
  }
  alternating.requests[3].reject(new Error('network failure')); await flush();
  await alternating.advance(500); alternating.requests[4].resolve(result('Ajwa', 70, 50)); await flush();
  assert.equal(alternating.published.at(-1), null, 'error resets confirmation samples'); alternating.owner.stop();
  const timeout = harness(); timeout.owner.setTarget(box(), false); timeout.owner.start(); await timeout.advance();
  await timeout.advance(10000); assert.equal(timeout.requests[0].signal.aborted, true);
  assert.equal(timeout.requests.length, 2, 'timeout clears ownership and schedules fresh capture immediately');
  assert.equal(timeout.overlaps().maxRequests, 1); timeout.owner.stop();
  const acceptedTimeout = harness(); acceptedTimeout.owner.setTarget(box(), false); acceptedTimeout.owner.start(); await acceptedTimeout.advance();
  acceptedTimeout.requests[0].resolve(result()); await flush();
  assert.equal(acceptedTimeout.published.at(-1).variety, 'Ajwa');
  await acceptedTimeout.advance(500); await acceptedTimeout.advance(10000);
  assert.equal(acceptedTimeout.published.at(-1), null, 'timeout clears a previously accepted result');
  assert.equal(acceptedTimeout.retrying.at(-1), true);
  acceptedTimeout.requests[2].resolve(result('Ajwa', 70, 50)); await flush();
  assert.equal(acceptedTimeout.published.at(-1), null, 'timeout resets confirmation history'); acceptedTimeout.owner.stop();
  const long = harness(); long.owner.setTarget(box(), false); long.owner.start(); await long.advance();
  await long.advance(1800); long.requests[0].resolve(result()); await flush(); await long.advance();
  assert.equal(long.starts[1].at, 1800, 'long request starts next capture immediately'); long.owner.stop();
  const fallback = harness(); fallback.owner.setTarget(null, true); fallback.owner.start(); await fallback.advance();
  assert.equal(fallback.starts[0].target, null, 'full frame is reserved for detector fallback'); fallback.owner.stop();
  console.log('PASS: centered cover geometry; slow encode ownership; loss/IoU/lifecycle staleness; strong/weak confirmation; rejection; timeout; adaptive cadence; fallback.');
})().catch(error => { console.error(error); process.exitCode = 1; });
