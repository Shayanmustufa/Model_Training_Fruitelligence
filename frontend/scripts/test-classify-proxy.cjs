const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
const { NextResponse } = require('next/server');
const { randomUUID } = require('node:crypto');

const source = fs.readFileSync(path.join(__dirname, '../src/app/api/classify/route.ts'), 'utf8');
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
// Use the real metadata validation so this covers the route's consent decision,
// not a mock that simply repeats the expected result.
const validationSource = fs.readFileSync(path.join(__dirname, '../src/lib/collection/validation.ts'), 'utf8');
const validationContext = { exports: {}, require };
vm.runInNewContext(ts.transpileModule(validationSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, validationContext);

async function runCase(payload, status, timing, { storageConsent, storageFailure = false } = {}) {
  const requestId = randomUUID();
  let storageCalls = 0;
  const context = {
    exports: {}, Blob, File, FormData, Headers, process: { env: { CLASSIFY_API_URL: 'https://backend.example/' } },
    console: { error() {} },
    require(name) {
      if (name === 'next/server') return { NextResponse };
      if (name === '@/lib/collection/validation') return validationContext.exports;
      if (name === '@/lib/collection/service') return { async recordScan(request, id, captureMode, prediction) {
        storageCalls++;
        assert.equal(request.headers.get('cookie'), 'better-auth.session_token=current-google-session');
        assert.equal(id, requestId);
        assert.equal(captureMode, 'upload');
        assert.deepEqual(prediction, payload);
        if (storageFailure) throw new Error('Database unavailable');
        return { saved: true, setCookie: 'fyp_visit=test; Path=/; HttpOnly; SameSite=Lax' };
      } };
      throw new Error(`Unexpected route dependency: ${name}`);
    },
    async fetch(url, options) {
      assert.equal(url, 'https://backend.example/classify');
      assert.equal(options.method, 'POST');
      assert.deepEqual([...options.body.keys()], ['image'], 'Only the image is forwarded to inference');
      return new Response(JSON.stringify(payload), {
        status,
        headers: { 'Content-Type': 'application/json', ...(timing ? { 'Server-Timing': timing } : {}), 'X-Private-Backend': 'do-not-forward' },
      });
    },
  };
  vm.runInNewContext(code, context);
  const formData = new FormData();
  formData.append('image', new Blob(['image'], { type: 'image/png' }), 'date.png');
  if (storageConsent !== undefined) {
    formData.append('request_id', requestId);
    formData.append('capture_mode', 'upload');
    formData.append('storage_consent', String(storageConsent));
  }
  const response = await context.exports.POST({
    headers: new Headers({ cookie: 'better-auth.session_token=current-google-session' }),
    async formData() { return formData; },
  });
  assert.equal(response.status, status);
  assert.equal(response.headers.get('Server-Timing'), timing || null);
  assert.equal(response.headers.get('X-Private-Backend'), null);
  const result = await response.json();
  assert.deepEqual(result, status === 200 ? payload : { error: payload.detail });
  const shouldStore = status === 200 && storageConsent === true;
  assert.equal(storageCalls, shouldStore ? 1 : 0);
  assert.equal(response.headers.get('X-Scan-Saved'), shouldStore ? String(!storageFailure) : null);
  assert.equal(response.headers.get('X-Scan-Storage-Error'), shouldStore && storageFailure ? 'true' : null);
  assert.equal(response.headers.get('Set-Cookie'), shouldStore && !storageFailure ? 'fyp_visit=test; Path=/; HttpOnly; SameSite=Lax' : null);
}

(async () => {
  const timing = 'preprocess;dur=2.000, gate;dur=3.000, classify;dur=4.000';
  await runCase({ is_date: true, variety: 'Ajwa', confidence: 90 }, 200, timing);
  await runCase({ is_date: false, variety: null, confidence: 0 }, 200, 'preprocess;dur=2.000, gate;dur=3.000, classify;dur=0.000');
  await runCase({ is_date: true, variety: 'Ajwa' }, 200, null);
  await runCase({ detail: 'Unavailable' }, 503, timing);
  const prediction = { is_date: true, variety: 'Ajwa', confidence: 90 };
  await runCase(prediction, 200, timing, { storageConsent: true });
  await runCase(prediction, 200, timing, { storageConsent: true, storageFailure: true });
  await runCase(prediction, 200, timing, { storageConsent: false, storageFailure: true });
  await runCase({ detail: 'Unavailable' }, 503, timing, { storageConsent: true });
  console.log('Classification proxy passed: inference payload/timing preserved, optional storage isolated, session-only consent bypasses recording, backend errors never persist.');
})().catch(error => { console.error(error); process.exitCode = 1; });
