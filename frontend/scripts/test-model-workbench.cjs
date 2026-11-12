/* eslint-disable @typescript-eslint/no-require-imports -- Native Node CommonJS test runner. */
/* Real-browser storage, decoding, concurrency and backup regression checks; no new dependencies. */
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const esbuild = require(require.resolve('esbuild', { paths: [path.dirname(require.resolve('tsx/package.json'))] }));

const frontend = path.resolve(__dirname, '..');
const candidates = [
  process.env.WORKBENCH_TEST_BROWSER,
  path.join(process.env.PROGRAMFILES || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe'),
  path.join(process.env['PROGRAMFILES(X86)'] || 'C:/Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'),
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].filter(Boolean);
const browser = candidates.find(p => fs.existsSync(p));
if (!browser) throw new Error('Chrome or Edge required; set WORKBENCH_TEST_BROWSER to its executable.');
const source = path.join(frontend, 'src/lib/model-workbench/storage.ts');

async function browserChecks() {
  const W = Workbench;
  const results = [];
  function assert(condition, message) { if (!condition) throw new Error(message); }
  async function rejects(action, code) {
    try { await action(); } catch (error) {
      if (code) assert(error.code === code, `Expected ${code}, received ${error.code || error.message}`);
      return;
    }
    throw new Error(`Expected rejection ${code || ''}`);
  }
  async function test(name, run) {
    try { await run(); results.push({ name, ok: true }); }
    catch (error) { results.push({ name, ok: false, error: error.stack || String(error) }); }
  }
  async function image(type = 'image/png', width = 80, height = 80, color = 'green') {
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    canvas.getContext('2d').fillStyle = color; canvas.getContext('2d').fillRect(0, 0, width, height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, type));
    return Object.assign(blob, { name: `dates.${type.split('/')[1]}` });
  }
  function variety(name, images = []) { return { id: crypto.randomUUID(), name, images }; }
  function dataset(owner = crypto.randomUUID()) { const draft = W.newDraft(owner); draft.varieties.push(variety('Aseel')); return draft; }
  async function bytesEqual(a, b) {
    const x = new Uint8Array(await a.arrayBuffer()), y = new Uint8Array(await b.arrayBuffer());
    return x.length === y.length && x.every((v, i) => v === y[i]);
  }
  const good = await W.validateImage(await image());
  await test('Unicode, whitespace and case label collisions', async () => {
    const list = [variety('Aseel')];
    assert(W.normalizeName('  ＡＳＥＥＬ  ') === 'aseel', 'NFKC normalization');
    await rejects(() => W.validateName('ＡＳＥＥＬ', list), 'duplicateName');
    await rejects(() => W.validateName('  ', list), 'invalidName');
    await rejects(() => W.validateName('x'.repeat(81), list), 'invalidName');
    assert(W.validateName('  New   dates  ', list) === 'New dates', 'Whitespace cleanup');
    assert(W.validateName('أصيل', list) === 'أصيل', 'Arabic labels');
  });
  await test('PNG, JPEG and WebP decode, hash and preserve original bytes', async () => {
    for (const type of ['image/png', 'image/jpeg', 'image/webp']) {
      const original = await image(type), validated = await W.validateImage(original);
      assert(validated.type === type && validated.width === 80 && validated.height === 80, type);
      assert(validated.sha256.length === 64, 'SHA-256');
      assert(await bytesEqual(original, validated.blob), 'Original image bytes preserved');
      assert((await W.validateImage(original)).sha256 === validated.sha256, 'Stable digest');
    }
  });
  await test('Signatures, MIME mismatch, corrupt decode, dimension and file limits', async () => {
    await rejects(() => W.validateImage(new Blob(['not an image'])), 'unsupportedImage');
    await rejects(() => W.validateImage(good.blob.slice(0, good.size, 'image/jpeg')), 'unsupportedImage');
    await rejects(() => W.validateImage(new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0])], { type: 'image/png' })), 'invalidImage');
    await rejects(() => W.validateImage(new Blob([new Uint8Array(W.LIMITS.maxImageBytes + 1)])), 'imageTooLarge');
    await rejects(async () => W.validateImage(await image('image/png', 32, 80)), 'invalidDimensions');
    await rejects(async () => W.validateImage(await image('image/png', 8193, 64)), 'invalidDimensions');
  });
  await test('Same-label duplicates and conflicting labels', async () => {
    const draft = dataset(); draft.varieties[0].images.push(good); draft.varieties.push(variety('Ajwa'));
    await rejects(() => W.assertImageAddition(draft, draft.varieties[0].id, good), 'duplicateImage');
    await rejects(() => W.assertImageAddition(draft, draft.varieties[1].id, good), 'conflictingImage');
  });
  await test('Dataset byte and image count limits', async () => {
    const draft = dataset();
    draft.varieties[0].images = Array.from({ length: W.LIMITS.maxImages }, (_, i) => ({ ...good, sha256: String(i) }));
    await rejects(() => W.assertImageAddition(draft, draft.varieties[0].id, { ...good, sha256: 'new' }), 'tooManyImages');
    draft.varieties[0].images = [{ ...good, size: W.LIMITS.maxDatasetBytes }];
    await rejects(() => W.assertImageAddition(draft, draft.varieties[0].id, { ...good, sha256: 'new' }), 'datasetTooLarge');
  });
  const owner = crypto.randomUUID();
  let persisted;
  await test('IndexedDB persistence and administrator isolation', async () => {
    assert(await W.loadDraft(owner) === null, 'New owner is empty');
    const draft = dataset(owner); draft.varieties[0].images.push(good);
    persisted = await W.saveDraft(draft, null);
    assert(persisted.revision === 1, 'First revision');
    const loaded = await W.loadDraft(owner);
    assert(loaded.ownerId === owner && loaded.varieties[0].images[0].sha256 === good.sha256, 'Reload restores metadata');
    assert(await bytesEqual(loaded.varieties[0].images[0].blob, good.blob), 'Reload restores Blob');
    assert(await W.loadDraft(crypto.randomUUID()) === null, 'Other administrator cannot see owner draft');
    await rejects(() => W.saveDraft(draft, null), 'draftConflict');
  });
  await test('Fresh page reload and two-tab optimistic revision conflict', async () => {
    const frame = document.createElement('iframe'); frame.src = '/frame'; document.body.append(frame);
    await new Promise((resolve, reject) => { frame.onload = resolve; frame.onerror = reject; });
    try {
      const other = frame.contentWindow.Workbench;
      const loaded = await other.loadDraft(owner);
      assert(loaded.revision === persisted.revision, 'Fresh page sees stored draft');
      const stale = await W.loadDraft(owner);
      const attempts = await Promise.allSettled([W.saveDraft(stale, stale.revision), other.saveDraft(loaded, loaded.revision)]);
      assert(attempts.filter(r => r.status === 'fulfilled').length === 1, 'Exactly one concurrent tab wins');
      const rejected = attempts.find(r => r.status === 'rejected');
      assert(rejected.reason.code === 'draftConflict', 'Stale tab receives conflict');
      const current = await W.loadDraft(owner);
      const empty = await W.saveDraft(W.newDraft(owner), current.revision);
      assert(empty.revision === current.revision + 1 && !empty.varieties.length, 'Explicit clear preserves revision ordering');
      await rejects(() => W.saveDraft(stale, stale.revision), 'draftConflict');
    } finally { frame.remove(); }
  });
  await test('Backup roundtrip, account rebinding and exact bytes', async () => {
    const draft = dataset(); draft.varieties[0].images.push(good); draft.varieties.push(variety('Ajwa'));
    draft.varieties[1].images.push(await W.validateImage(await image('image/webp', 80, 80, 'red')));
    const archive = W.exportDraft(draft), newOwner = crypto.randomUUID();
    const restored = await W.importDraft(archive, newOwner);
    assert(restored.ownerId === newOwner && restored.id !== draft.id, 'Import binds fresh draft to current administrator');
    assert(restored.varieties.map(v => v.name).join(',') === 'Aseel,Ajwa', 'Labels preserve order');
    for (let i = 0; i < 2; i++) assert(await bytesEqual(restored.varieties[i].images[0].blob, draft.varieties[i].images[0].blob), 'Original backup bytes');
  });
  await test('Truncated, altered, oversized and duplicate-label backups reject', async () => {
    const draft = dataset(); draft.varieties[0].images.push(good);
    const archive = W.exportDraft(draft);
    await rejects(() => W.importDraft(archive.slice(0, archive.size - 1), owner));
    await rejects(() => W.importDraft(new Blob(['wrong-magic', archive]), owner));
    const raw = new Uint8Array(await archive.arrayBuffer()); raw[raw.length - 15] ^= 1;
    await rejects(() => W.importDraft(new Blob([raw]), owner));
    const magicLength = new TextEncoder().encode('AGROVIS-WB-1\n').length;
    const original = new Uint8Array(await archive.arrayBuffer());
    const manifestLength = new DataView(original.buffer).getUint32(magicLength, false);
    const manifest = JSON.parse(new TextDecoder().decode(original.slice(magicLength + 4, magicLength + 4 + manifestLength)));
    async function altered(change) {
      const edited = structuredClone(manifest); change(edited);
      const json = new TextEncoder().encode(JSON.stringify(edited));
      const size = new Uint8Array(4); new DataView(size.buffer).setUint32(0, json.length, false);
      return new Blob([original.slice(0, magicLength), size, json, original.slice(magicLength + 4 + manifestLength)]);
    }
    await rejects(async () => W.importDraft(await altered(m => { m.varieties[0].images[0].sha256 = 'a'.repeat(64); }), owner));
    await rejects(async () => W.importDraft(await altered(m => { m.varieties.push({ ...m.varieties[0], id: crypto.randomUUID(), images: [] }); }), owner));
    await rejects(async () => W.importDraft(await altered(m => { m.varieties[0].images[0].offset = 1; }), owner));
    await rejects(async () => W.importDraft(await altered(m => { m.schemaVersion = 99; }), owner));
    const fakeOversized = new Blob([]); Object.defineProperty(fakeOversized, 'size', { value: W.LIMITS.maxDatasetBytes + 3 * 1024 * 1024 });
    await rejects(() => W.importDraft(fakeOversized, owner), 'invalidArchive');
  });
  await test('Unavailable IndexedDB, quota denial and failed writes remain explicit', async () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'indexedDB');
    Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined });
    try { await rejects(() => W.loadDraft(owner), 'storageUnavailable'); }
    finally { if (descriptor) Object.defineProperty(window, 'indexedDB', descriptor); else delete window.indexedDB; }
    const originalPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function () { throw new DOMException('Test quota exceeded', 'QuotaExceededError'); };
    try { await rejects(() => W.saveDraft(dataset(), null), 'storageQuota'); }
    finally { IDBObjectStore.prototype.put = originalPut; }
    IDBObjectStore.prototype.put = function () { throw new DOMException('Test write failed', 'UnknownError'); };
    try { await rejects(() => W.saveDraft(dataset(), null), 'storageFailed'); }
    finally { IDBObjectStore.prototype.put = originalPut; }
  });
  await test('Corrupt stored schema rejects without silent reset', async () => {
    const corruptOwner = crypto.randomUUID();
    await new Promise((resolve, reject) => {
      const request = indexedDB.open('agrovisoon-model-workbench', 1);
      request.onerror = reject;
      request.onsuccess = () => {
        const database = request.result, tx = database.transaction('drafts', 'readwrite');
        tx.objectStore('drafts').put({ ownerId: corruptOwner, schemaVersion: 999 });
        tx.oncomplete = () => { database.close(); resolve(); }; tx.onabort = reject;
      };
    });
    await rejects(() => W.loadDraft(corruptOwner), 'draftCorrupt');
    await rejects(() => W.loadDraft(corruptOwner), 'draftCorrupt');
  });
  await test('Explicit corrupt recovery affects only own corrupt record and rejects healthy races', async () => {
    const corruptOwner = crypto.randomUUID();
    const healthy = await W.saveDraft(dataset(), null);
    await new Promise((resolve, reject) => {
      const request = indexedDB.open('agrovisoon-model-workbench', 1);
      request.onerror = reject;
      request.onsuccess = () => {
        const database = request.result, tx = database.transaction('drafts', 'readwrite');
        tx.objectStore('drafts').put({ ownerId: corruptOwner, schemaVersion: 999, revision: 8 });
        tx.oncomplete = () => { database.close(); resolve(); }; tx.onabort = reject;
      };
    });
    await rejects(() => W.loadDraft(corruptOwner), 'draftCorrupt');
    const recovered = await W.resetCorruptDraft(corruptOwner);
    assert(recovered.ownerId === corruptOwner && recovered.revision === 9 && !recovered.varieties.length, 'Explicit reset creates own empty next revision');
    assert((await W.loadDraft(corruptOwner)).id === recovered.id, 'Recovered draft persists');
    assert((await W.loadDraft(healthy.ownerId)).id === healthy.id, 'Other owner remains untouched');
    await rejects(() => W.resetCorruptDraft(corruptOwner), 'draftConflict');
    await rejects(() => W.resetCorruptDraft(healthy.ownerId), 'draftConflict');
    await rejects(() => W.resetCorruptDraft(crypto.randomUUID()), 'draftConflict');
    await rejects(() => W.saveDraft(dataset(corruptOwner), 8), 'draftConflict');
  });

  return results;
}

(async () => {
  const bundle = await esbuild.build({ entryPoints: [source], bundle: true, format: 'iife', globalName: 'Workbench', write: false, target: 'chrome120' });
  const script = bundle.outputFiles[0].text;
  const runtime = path.resolve(frontend, '../.dev-runtime');
  fs.mkdirSync(runtime, { recursive: true });
  const profile = fs.mkdtempSync(path.join(runtime, 'workbench-test-'));
  let browserProcess;
  let finish;
  const completed = new Promise(resolve => { finish = resolve; });
  const server = http.createServer((request, response) => {
    if (request.url === '/result' && request.method === 'POST') {
      let body = ''; request.on('data', chunk => { body += chunk; if (body.length > 100000) request.destroy(); });
      request.on('end', () => { response.end('ok'); try { finish(JSON.parse(body)); } catch { finish([{ name: 'Invalid browser response', ok: false }]); } });
      return;
    }
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.end(`<!doctype html><meta charset="utf-8"><title>Model workbench storage checks</title><script>${script}</script>${request.url === '/frame' ? '' : `<script>(${browserChecks.toString()})().then(results=>fetch('/result',{method:'POST',body:JSON.stringify(results)})).catch(error=>fetch('/result',{method:'POST',body:JSON.stringify([{name:'Runner',ok:false,error:String(error.stack||error)}])}));</script>`}`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const timer = setTimeout(() => finish([{ name: 'Browser timeout', ok: false }]), 60000);
  try {
    browserProcess = spawn(browser, ['--headless=new', '--disable-gpu', '--disable-software-rasterizer', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}`], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let browserError = '';
    browserProcess.stderr.on('data', chunk => { browserError = (browserError + chunk.toString()).slice(-1500); });
    browserProcess.on('exit', code => { if (code) finish([{ name: 'Browser exit', ok: false, error: `Exit ${code}: ${browserError}` }]); });
    browserProcess.on('error', error => finish([{ name: 'Browser launch', ok: false, error: String(error) }]));
    const results = await completed;
    for (const result of results) console.log(`${result.ok ? 'PASS' : 'FAIL'} ${result.name}${result.error ? `\n${result.error}` : ''}`);
    console.log(`${results.filter(r => r.ok).length}/${results.length} browser checks passed`);
    if (results.some(r => !r.ok)) process.exitCode = 1;
  } finally {
    clearTimeout(timer); server.close();
    if (browserProcess) { browserProcess.kill(); await new Promise(resolve => { browserProcess.once('exit', resolve); setTimeout(resolve, 2000); }); }
    // mkdtemp created this exact directory inside the repository's ignored runtime folder.
    if (path.dirname(profile) === runtime && path.basename(profile).startsWith('workbench-test-')) {
      try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch { /* Browser may briefly retain its profile lock. */ }
    }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
