const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
const { NextResponse } = require('next/server');

const source = fs.readFileSync(path.join(__dirname, '../src/app/api/classify/route.ts'), 'utf8');
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

async function runCase(payload, status, timing) {
  const context = {
    exports: {}, Blob, process: { env: { CLASSIFY_API_URL: 'https://backend.example/' } },
    console: { error() {} },
    require(name) {
      assert.equal(name, 'next/server');
      return { NextResponse };
    },
    async fetch(url, options) {
      assert.equal(url, 'https://backend.example/classify');
      assert.equal(options.method, 'POST');
      return new Response(JSON.stringify(payload), {
        status,
        headers: { 'Content-Type': 'application/json', ...(timing ? { 'Server-Timing': timing } : {}), 'X-Private-Backend': 'do-not-forward' },
      });
    },
  };
  vm.runInNewContext(code, context);
  const formData = new FormData();
  formData.append('image', new Blob(['image'], { type: 'image/png' }), 'date.png');
  const response = await context.exports.POST({ async formData() { return formData; } });
  assert.equal(response.status, status);
  assert.equal(response.headers.get('Server-Timing'), timing || null);
  assert.equal(response.headers.get('X-Private-Backend'), null);
  const result = await response.json();
  assert.deepEqual(result, status === 200 ? payload : { error: payload.detail });
}

(async () => {
  const timing = 'preprocess;dur=2.000, gate;dur=3.000, classify;dur=4.000';
  await runCase({ is_date: true, variety: 'Ajwa', confidence: 90 }, 200, timing);
  await runCase({ is_date: false, variety: null, confidence: 0 }, 200, 'preprocess;dur=2.000, gate;dur=3.000, classify;dur=0.000');
  await runCase({ is_date: true, variety: 'Ajwa' }, 200, null);
  await runCase({ detail: 'Unavailable' }, 503, timing);
  console.log('Classification proxy regression checks passed (success, rejection, absent timing, error).');
})().catch(error => { console.error(error); process.exitCode = 1; });
