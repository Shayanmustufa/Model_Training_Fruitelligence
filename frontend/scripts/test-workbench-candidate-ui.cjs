/* eslint-disable @typescript-eslint/no-require-imports -- Native browser regression runner. */
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '..');
const runtime = path.resolve(root, '../.dev-runtime/candidate-ui');
const browser = [process.env.WORKBENCH_TEST_BROWSER, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find(file => fs.existsSync(file));
if (!browser) throw new Error('Chrome or Edge required; set WORKBENCH_TEST_BROWSER.');
const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

async function browserChecks() {
  const fixture = window.candidateFixture, t = fixture.messages;
  const results = fixture.results = [];
  const assert = (value, message) => { if (!value) throw new Error(message); };
  const wait = async predicate => { const end = Date.now() + 10000; while (!predicate()) { if (Date.now() > end) throw new Error('UI state timeout'); await new Promise(resolve => setTimeout(resolve, 30)); } };
  const ui = () => document.querySelector('#root');
  const button = key => [...ui().querySelectorAll('button')].find(node => node.textContent.trim() === t[key]);
  const text = () => ui().textContent;
  const displayed = value => [...ui().querySelectorAll('bdi')].some(node => node.textContent === value);
  const files = (input, file) => { const transfer = new DataTransfer(); transfer.items.add(file); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })); };
  async function check(name, run) { fixture.currentTest = name; await run(); results.push({ name, ok: true }); }
  await wait(() => document.querySelector('#candidate-submission')?.value && button('classify'));
  await check('No model disables classification and image upload', async () => { assert(button('classify').disabled && button('uploadImage').disabled, 'Controls must be disabled'); });
  const artifact = fixture.artifact;
  const upload = async candidate => {
    const inputs = [...document.querySelectorAll('input[type=file]')];
    files(inputs[0], new File([JSON.stringify(candidate)], 'candidate.json', { type: 'application/json' }));
    files(inputs[1], new File([new Uint8Array(candidate.weightsBytes)], 'candidate.safetensors'));
    await wait(() => !button('import').disabled);
    button('import').click();
  };
  await check('Import sends bounded binary chunks and activates model', async () => { await upload(artifact); await wait(() => displayed(artifact.modelId) && !button('uploadImage').disabled); assert(fixture.chunks.length === 2 && fixture.chunks.every(size => size <= 1048576), 'Bounded two-chunk upload'); });
  await check('Version, revision and human supplied dynamic labels display', async () => { assert(artifact.classes.every(item => displayed(item.name)) && displayed(artifact.modelId), 'Metadata and untranslated labels'); });
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 80; canvas.getContext('2d').fillRect(0, 0, 80, 80);
  const image = new File([await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))], 'dates.png', { type: 'image/png' });
  await check('Image preview and candidate prediction use dynamic labels', async () => {
    files(document.querySelector('input[accept="image/jpeg,image/png,image/webp"]'), image);
    await wait(() => document.querySelector('img') && !button('classify').disabled);
    button('classify').click(); await wait(() => ui().querySelectorAll('progress').length === artifact.classCount);
    const probabilities = [...ui().querySelectorAll('progress')];
    assert(probabilities.length === 2 && probabilities.every((node, index) => node.getAttribute('aria-label') === artifact.classes[index].name), 'Ordered probability rows');
    assert(ui().querySelector('[aria-live=polite]')?.textContent.includes(artifact.classes[1].name), 'Prediction result displays returned label');
    assert(fixture.classifications[0].includes(artifact.modelId), 'Request binds model version');
  });
  await check('Invalid replacement preserves usable previous candidate', async () => {
    fixture.rejectReplacement = true;
    await upload({ ...artifact, modelId: '22222222-2222-4222-8222-222222222222' });
    await wait(() => document.querySelector('[role=alert]') && !button('import').disabled);
    assert(displayed(artifact.modelId) && !displayed('22222222-2222-4222-8222-222222222222') && !button('classify').disabled, 'Prior model remains active');
    fixture.rejectReplacement = false;
  });
  await check('Invalid image clears prior preview and classification input', async () => {
    files(document.querySelector('input[accept="image/jpeg,image/png,image/webp"]'), new File(['bad'], 'bad.txt', { type: 'text/plain' }));
    await wait(() => button('classify').disabled); assert(!document.querySelector('img'), 'Previous preview cleared');
  });
  await check('Switching submissions resets prediction and changes class count', async () => {
    const select = document.querySelector('#candidate-submission'); select.value = fixture.second.submissionId; select.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(() => displayed(fixture.second.modelId) && fixture.second.classes.every(item => displayed(item.name)) && !button('uploadImage').disabled);
    assert(select.value === fixture.second.submissionId && !ui().querySelector('progress') && !displayed(artifact.modelId) && fixture.second.classes.every(item => displayed(item.name)), 'Job switch has three bound classes');
  });
  await check('Responsive controls have no horizontal overflow', async () => { assert(document.documentElement.scrollWidth <= innerWidth + 1, `Overflow ${document.documentElement.scrollWidth}/${innerWidth}`); assert([...document.querySelectorAll('button')].every(node => node.getBoundingClientRect().height >= 43), 'Touch targets'); });
  await check('Correct locale direction and translated interface', async () => { assert(document.documentElement.dir === (fixture.locale === 'en' ? 'ltr' : 'rtl'), 'Direction'); assert(text().includes(t.title) && !text().includes('modelWorkbenchDemo.'), 'Translation resolved'); });
  await check('Controls can receive keyboard focus', async () => { const control = button('refresh'); control.focus(); assert(document.activeElement === control, 'Focus reaches refresh'); });
  return results;
}

(async () => {
  fs.mkdirSync(runtime, { recursive: true });
  const entry = `import React from 'react';import {createRoot} from 'react-dom/client';import {NextIntlClientProvider} from 'next-intl';import Component from './src/components/admin/WorkbenchModelDemo';import en from './messages/en.json';import ur from './messages/ur.json';import ar from './messages/ar.json';
  const locale=new URL(location.href).searchParams.get('locale')||'en', messages={en,ur,ar}[locale];document.documentElement.lang=locale;document.documentElement.dir=locale==='en'?'ltr':'rtl';
  const id='11111111-1111-4111-8111-111111111111', secondId='33333333-3333-4333-8333-333333333333';
  const artifact={version:1,modelId:'44444444-4444-4444-8444-444444444444',submissionId:id,revision:7,manifestSha256:'a'.repeat(64),architecture:'mobilevit_s',architectureVersion:'timm-1.0.29',resizeMode:'stretch',format:'safetensors',classCount:2,classes:[{id:'55555555-5555-4555-8555-555555555555',name:'Grower named dates'},{id:'66666666-6666-4666-8666-666666666666',name:'\\u0646\\u06cc\\u0627 \\u06a9\\u06be\\u062c\\u0648\\u0631 \\u0635\\u0646\\u0641'}],inputSize:224,normalization:'imagenet',weightsBytes:1048608,weightsSha256:'b'.repeat(64)};
  const second={...artifact,submissionId:secondId,modelId:'77777777-7777-4777-8777-777777777777',revision:8,classCount:3,classes:[...artifact.classes,{id:'88888888-8888-4888-8888-888888888888',name:'Third human variety'}]};
  const fixture=window.candidateFixture={locale,messages:messages.modelWorkbenchDemo,artifact,second,chunks:[],classifications:[],rejectReplacement:false,modelReads:0};let current=null;
  window.fetch=async(url,init={})=>{url=String(url);let value={},status=200;
  if(url.endsWith('/submissions'))value={jobs:[{id,revision:7,status:'received',receivedAt:'2026-11-13T00:00:00Z'},{id:secondId,revision:8,status:'received',receivedAt:'2026-11-13T00:00:00Z'}]};
  else if(url.endsWith('/model')){fixture.modelReads++;value={state:url.includes(secondId)?'model_ready':current?'model_ready':'awaiting_model',model:url.includes(secondId)?second:current};}
  else if(url.endsWith('/imports'))value={importId:'99999999-9999-4999-8999-999999999999',chunkBytes:1048576};
  else if(url.includes('/chunks/')){fixture.chunks.push(init.body.size);value={ok:true};}
  else if(url.endsWith('/finalize')){if(fixture.rejectReplacement){value={code:'invalid_weights'};status=422;}else{current=artifact;value={state:'model_ready',model:artifact};}}
  else if(url.includes('/classify?')){fixture.classifications.push(url);value={modelId:artifact.modelId,submissionId:id,revision:7,prediction:{...artifact.classes[1],confidence:.8},probabilities:artifact.classes.map((item,i)=>({...item,probability:i?.8:.2}))};}
  return Response.json(value,{status});};
  createRoot(document.querySelector('#root')).render(<NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC"><Component active={true}/></NextIntlClientProvider>);
  (${browserChecks.toString()})().then(value=>window.testResult=value).catch(error=>window.testResult=[...(fixture.results||[]),{name:fixture.currentTest||'Browser UI',ok:false,error:String(error.stack||error)}]);`;
  const bundle = await esbuild.build({ stdin: { contents: entry, resolveDir: root, loader: 'tsx' }, bundle: true, format: 'iife', write: false, platform: 'browser', define: { 'process.env.NODE_ENV': '"production"' }, target: 'chrome120', tsconfig: path.join(root, 'tsconfig.json') });
  const styles = [];
  function findStyles(dir) { if (!fs.existsSync(dir)) return; for (const name of fs.readdirSync(dir, { withFileTypes: true })) { const file = path.join(dir, name.name); if (name.isDirectory()) findStyles(file); else if (name.name.endsWith('.css')) styles.push(fs.readFileSync(file, 'utf8')); } }
  findStyles(path.join(root, '.next/static'));
  if (!styles.length) {
    const cssPath = path.join(root, 'src/app/globals.css');
    const generated = await require('postcss')([require('@tailwindcss/postcss')({ base: root })]).process(fs.readFileSync(cssPath, 'utf8'), { from: cssPath });
    styles.push(generated.css);
  }
  const server = http.createServer((request, response) => { response.setHeader('Content-Type', 'text/html; charset=utf-8'); response.end(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${styles.join('\n')}</style><style>body{margin:0;background:#f6f8f5;color:#18281d;font-family:Arial,sans-serif}main{max-width:1100px;margin:auto;padding:20px}h1{font-size:24px;margin-bottom:20px}#root{min-width:0}</style></head><body><main><h1>Agrovisoon · Model workbench</h1><div id="root"></div></main><script>${bundle.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script></body></html>`); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const profile = fs.mkdtempSync(path.join(runtime, 'profile-'));
  const child = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  let socket; let errors = ''; child.stderr.on('data', chunk => { errors = (errors + chunk.toString()).slice(-2000); });
  child.on('error', error => { errors = error.message; });
  const deadline = Date.now() + 120000;
  async function until(action) { while (Date.now() < deadline) { const value = await action(); if (value) return value; await pause(100); } throw new Error('Browser timeout: ' + errors); }
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    await until(() => fs.existsSync(portFile)); const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    let serial = 0; const pending = new Map();
    socket.onmessage = event => { const value = JSON.parse(event.data); if (value.id) { const task = pending.get(value.id); if (task) { pending.delete(value.id); if (value.error) task.reject(new Error(value.error.message)); else task.resolve(value.result); } } };
    const cdp = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++serial; const timer = setTimeout(() => { pending.delete(id); reject(new Error('Browser command timed out: ' + method)); }, 15000);
      pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } });
      socket.send(JSON.stringify({ id, method, params }));
    });
    await cdp('Page.enable'); let count = 0;
    for (const [locale, width] of [['en', 1440], ['en', 768], ['en', 390], ['ur', 390], ['ar', 390]]) {
      await cdp('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: false });
      await cdp('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/?locale=${locale}` });
      const result = await until(async () => (await cdp('Runtime.evaluate', { expression: 'window.testResult', returnByValue: true })).result.value);
      for (const test of result) { console.log(`${test.ok ? 'PASS' : 'FAIL'} ${locale}/${width}: ${test.name}${test.error ? '\n' + test.error : ''}`); if (!test.ok) process.exitCode = 1; else count++; }
      if (result.every(test => test.ok)) {
        const reads = (await cdp('Runtime.evaluate', { expression: 'window.candidateFixture.modelReads', returnByValue: true })).result.value;
        await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
        await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
        await until(async () => (await cdp('Runtime.evaluate', { expression: 'window.candidateFixture.modelReads', returnByValue: true })).result.value > reads);
        console.log(`PASS ${locale}/${width}: Enter activates focused refresh`); count++;
      }
      const screenshot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      fs.writeFileSync(path.join(runtime, `${locale}-${width}.png`), Buffer.from(screenshot.data, 'base64'));
    }
    console.log(`${count} candidate browser UI checks passed; screenshots saved in ignored runtime directory.`);
  } finally {
    socket?.close(); server.closeAllConnections(); server.close(); child.kill();
    await Promise.race([new Promise(resolve => child.once('exit', resolve)), pause(2000)]);
    if (path.dirname(profile) === runtime && path.basename(profile).startsWith('profile-')) { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch { /* Browser may retain its profile lock briefly. */ } }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
