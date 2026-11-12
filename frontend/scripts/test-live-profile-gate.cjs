const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../src/components/sections/AIClassifierDemo.tsx'), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
function harness({ runEffects = false, profileResponse } = {}) {
  const cells = []; let cursor = 0; const starts = [];
  const effects = []; let mounted = false;
  const react = {
    useState(initial) { const i = cursor++; if (!(i in cells)) cells[i] = initial; return [cells[i], value => { cells[i] = value; }]; },
    useRef(initial) { const i = cursor++; if (!(i in cells)) cells[i] = { current: initial }; return cells[i]; },
    useEffect(fn) { if (runEffects && !mounted) effects.push(fn); }, useCallback: fn => fn,
  };
  const jsx = (type, props) => ({ type, props });
  const context = { exports: {}, fetch: url => url === '/api/profile' ? profileResponse : Promise.resolve({ json: async () => ({ backend: 'alive' }) }), require(name) {
    if (name === 'react') return react;
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === 'next-intl') return { useTranslations: () => key => key };
    if (name.includes('LiveDemoLayout')) return { useLiveDemo: () => ({ isLiveDemo: false, setIsLiveDemo: value => starts.push(value) }) };
    if (name.includes('HealthProfileModal')) return { default: 'HealthProfileModal', __esModule: true };
    return new Proxy({ __esModule: true, default: name }, { get: (target, key) => key in target ? target[key] : String(key) });
  } };
  vm.runInNewContext(code, context);
  function all(node) { if (!node || typeof node !== 'object') return []; return [node, ...[].concat(node.props?.children || []).flatMap(all)]; }
  function render() {
    cursor = 0;
    const nodes = all(context.exports.default());
    if (!mounted) { mounted = true; effects.forEach(effect => effect()); }
    return {
      modal: nodes.find(n => n.type === 'HealthProfileModal').props,
      toggle: nodes.find(n => n.type === 'button' && all(n).some(child => child === n ? false : child.type === 'Monitor')).props.onClick,
    };
  }
  return { render, starts, currentProfile: () => cells.find(value => value?.exists === true) };
}
const profile = { exists: true, country: 'Pakistan' };
const first = harness();
first.render().toggle();
const pending = first.render().modal;
assert.equal(pending.isOpen, true);
assert.equal(first.starts.length, 0, 'camera stays closed before saving');
pending.onSaved(profile);
assert.equal(first.starts.length, 0, 'save leaves confirmation visible');
pending.onClose(); // Intentionally use the old callback closure, before re-render.
assert.equal(first.starts.length, 1);
assert.equal(first.starts[0], true);
pending.onClose();
assert.equal(first.starts.length, 1, 'pending start consumed once');
const cancel = harness();
cancel.render().toggle();
cancel.render().modal.onClose();
cancel.render().toggle();
const reopened = cancel.render().modal;
reopened.onClose();
assert.equal(cancel.starts.length, 0, 'cancel and reopen retain no stale start');
const existing = harness();
existing.render().modal.onSaved(profile); // Normal/edit profile save.
existing.render().modal.onClose();
assert.equal(existing.starts.length, 0, 'normal/edit save does not start live');
existing.render().toggle();
assert.equal(existing.starts[0], true, 'existing profile starts live immediately');
async function verifyModal(preserveSaveConfirmation) {
  const modalSource = fs.readFileSync(path.join(__dirname, '../src/components/sections/HealthProfileModal.tsx'), 'utf8');
  const modalCode = ts.transpileModule(modalSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  let cursor = 0, closes = 0, saves = 0, scheduledDelay;
  const cells = [], cleanups = [], timers = new Map();
  const react = {
    useState(initial) { const i = cursor++; if (!(i in cells)) cells[i] = initial; return [cells[i], value => { cells[i] = typeof value === 'function' ? value(cells[i]) : value; }]; },
    useRef(initial) { const i = cursor++; if (!(i in cells)) cells[i] = { current: initial }; return cells[i]; },
    useEffect(fn) { const cleanup = fn(); if (cleanup) cleanups.push(cleanup); },
  };
  const jsx = (type, props) => ({ type, props });
  const context = { exports: {}, fetch: async () => ({ ok: true, json: async () => ({ saved: true, account: false }) }), setTimeout(fn, delay) { scheduledDelay = delay; timers.set(1, fn); return 1; }, clearTimeout: id => timers.delete(id), require(name) {
    if (name === 'react') return react;
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === 'next-intl') return { useTranslations: () => key => key };
    return new Proxy({}, { get: (_, key) => String(key) });
  } };
  vm.runInNewContext(modalCode, context);
  const tree = context.exports.default({ isOpen: true, onClose: () => closes++, onSaved: () => saves++, preserveSaveConfirmation });
  function all(node) { if (!node || typeof node !== 'object') return []; return [node, ...[].concat(node.props?.children || []).flatMap(all)]; }
  const nodes = all(tree);
  await nodes.find(node => node.type === 'form').props.onSubmit({ preventDefault() {} });
  assert.equal(saves, 1);
  assert.equal(scheduledDelay, 1200);
  const dismiss = nodes.find(node => node.type === 'button' && node.props['aria-label'] === 'cancel').props.onClick;
  dismiss();
  if (preserveSaveConfirmation) {
    assert.equal(closes, 0, 'live confirmation prevents early dismissal');
    assert.equal(timers.size, 1);
    timers.get(1)();
    assert.equal(closes, 1, 'live entry closes after confirmation timeout');
  } else {
    assert.equal(closes, 1, 'normal/edit modal still dismisses early');
    assert.equal(timers.size, 0, 'early dismissal removes stale callback');
  }
  cleanups.forEach(fn => fn());
}
(async () => {
  for (const saved of [false, true]) {
    let resolveProfile;
    const profileResponse = new Promise(resolve => { resolveProfile = resolve; });
    const delayed = harness({ runEffects: true, profileResponse });
    const latestChoice = { exists: true, country: 'Oman', saved };
    delayed.render().modal.onSaved(latestChoice);
    resolveProfile({ ok: true, json: async () => ({ exists: true, country: 'Pakistan', saved: !saved }) });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(delayed.currentProfile(), latestChoice, 'delayed stored profile cannot replace an explicit questionnaire/storage choice');
    assert.equal(delayed.currentProfile().saved, saved, 'latest storage choice survives delayed initial loading');
  }
  let resolveInitial;
  const ordinary = harness({ runEffects: true, profileResponse: new Promise(resolve => { resolveInitial = resolve; }) });
  ordinary.render();
  resolveInitial({ ok: true, json: async () => ({ exists: true, country: 'Pakistan', saved: true }) });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(ordinary.currentProfile().saved, true, 'initial saved profile still loads when no explicit choice intervenes');
  await verifyModal(true);
  await verifyModal(false);
  console.log('PASS: profile gate, saved old callback, single start, cancellation/reopen, normal/edit save, existing profile, modal confirmation timeout and safe early dismissal.');
})().catch(error => { console.error(error); process.exitCode = 1; });
