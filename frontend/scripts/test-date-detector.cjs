const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../src/hooks/useDateDetector.ts'), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
async function scenario(outcomes, cancelDuringRun = false, initializationFailure = false) {
  const states = [], effects = [], boxes = [], raf = [];
  let calls = 0, releases = 0, running = false, releaseDuringRun = false;
  let resolvePending;
  const session = {
    inputNames: ['input'], outputNames: ['output'],
    release: async () => { releases++; releaseDuringRun ||= running; },
    run: async () => {
      const outcome = outcomes[calls++];
      running = true;
      try {
        if (cancelDuringRun) await new Promise(r => { resolvePending = r; });
        if (outcome === 'error') throw new Error('injected inference failure');
        const data = new Float32Array(50); // [1,5,10], low confidence = valid empty frame
        if (outcome === 'malformed') return { output: { dims: [1, 5], data } };
        if (outcome === 'nonfinite') data[40] = NaN;
        if (typeof outcome === 'object') {
          data[0] = 320; data[10] = 320;
          data[20] = outcome.width; data[30] = outcome.height;
          data[40] = 0.9;
        }
        return { output: { dims: [1, 5, 10], data } };
      } finally { running = false; }
    },
  };
  const react = {
    useState: value => { const index = states.push(value) - 1; return [value, next => { states[index] = next; }]; },
    useRef: value => ({ current: value }),
    useEffect: fn => effects.push(fn),
  };
  const ort = { env: { wasm: {} }, InferenceSession: { create: async () => session }, Tensor: class { constructor() { if (initializationFailure) throw new Error('injected tensor setup failure'); } } };
  const context = {
    exports: {}, require: name => name === 'react' ? react : ort,
    process: { env: { NODE_ENV: 'production' } }, Float32Array,
    console: { warn() {}, error() {}, debug() {} }, performance: { now: () => 1000 },
    fetch: async () => ({ ok: true }), requestAnimationFrame: fn => raf.push(fn),
    document: { createElement: () => ({ getContext: () => ({ fillRect() {}, drawImage() {}, getImageData: () => ({ data: new Uint8Array(640 * 640 * 4) }) }) }) },
  };
  vm.runInNewContext(code, context);
  const video = { videoWidth: 640, videoHeight: 640, clientWidth: 640, clientHeight: 640, readyState: 2 };
  context.exports.useDateDetector({ videoRef: { current: video }, active: true, onBoxes: value => boxes.push(value), maxConsecutiveErrors: 3,
    confidenceThreshold: 0.4, minAreaFrac: 0.001, maxAreaFrac: 0.8, minAspect: 0.25, maxAspect: 4, minStableFrames: 2, lingerMs: 600 });
  effects[0]();
  const cleanup = effects[1]();
  const flush = () => new Promise(r => setImmediate(r));
  await flush();
  for (let i = 0; i < outcomes.length; i++) {
    assert.ok(raf.length, 'inference loop scheduled next frame');
    raf.shift()();
    await flush();
    if (cancelDuringRun) { cleanup(); assert.equal(releases, 0); resolvePending(); await flush(); break; }
  }
  return { states, boxes, calls, releases, releaseDuringRun, cleanup, raf };
}
(async () => {
  const failed = await scenario(['error', 'error', 'error']);
  assert.equal(failed.states[1], true);
  assert.equal(failed.states[2], null);
  assert.equal(failed.states[3], 'inference');
  assert.equal(failed.releases, 1);
  assert.equal(failed.raf.length, 0);
  assert.equal(failed.boxes.length, 2, 'one activation clear and one fallback clear');
  const recovered = await scenario(['error', 'error', 'success', 'error', 'error']);
  assert.equal(recovered.states[1], false, 'successful frame resets consecutive failures');
  assert.equal(recovered.states[0], true);
  recovered.cleanup();
  const cancelled = await scenario(['success'], true);
  assert.equal(cancelled.releases, 1);
  assert.equal(cancelled.releaseDuringRun, false);
  assert.equal(cancelled.states[1], false);
  for (const shape of [{ width: 160, height: 320 }, { width: 640, height: 320 }]) {
    const detected = await scenario([shape, shape]);
    assert.equal(detected.boxes.at(-1).length, 1, 'upright and close-up fruit accepted');
    detected.cleanup();
  }
  for (const shape of [{ width: 600, height: 600 }, { width: 50, height: 320 }]) {
    const rejected = await scenario([shape, shape]);
    assert.equal(rejected.boxes.length, 1, 'oversized and skinny candidates never published');
    assert.equal(rejected.states[1], false);
    rejected.cleanup();
  }
  for (const invalid of ['malformed', 'nonfinite']) {
    const bad = await scenario([invalid, invalid, invalid]);
    assert.equal(bad.states[3], 'inference');
    assert.equal(bad.releases, 1);
    assert.equal(bad.raf.length, 0);
  }
  const init = await scenario([], false, true);
  assert.equal(init.states[3], 'initialization');
  assert.equal(init.states[1], true);
  assert.equal(init.calls, 0);
  assert.equal(init.releases, 1, 'partially initialized session released');
  init.cleanup();
  console.log('PASS: failure/reset/cancel lifecycle, upright/close-up acceptance, size/aspect rejection, malformed/nonfinite output fallback, initialization fallback/release.');
})().catch(error => { console.error(error); process.exitCode = 1; });
