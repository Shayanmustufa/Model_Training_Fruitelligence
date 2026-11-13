/* eslint-disable @typescript-eslint/no-require-imports -- Native Node boundary runner. */
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const { randomUUID } = require('node:crypto');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '..');
async function main() {
  const source = name => path.join(root, 'src/lib', name).replaceAll('\\', '/');
  const build = await esbuild.build({ stdin: { contents: `export * from '${source('model-workbench/candidate-http.ts')}';export {WorkbenchServiceError} from '${source('model-workbench/contracts.ts')}';export {AccessError} from '${source('auth/policy.ts')}';`, resolveDir: root }, bundle: true, platform: 'node', format: 'cjs', write: false, plugins: [{ name: 'boundaries', setup(build) {
    build.onResolve({ filter: /^server-only$/ }, () => ({ path: 'empty', namespace: 'stub' }));
    build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: '' }));
    build.onLoad({ filter: /[\\/]auth[\\/]access\.ts$/ }, () => ({ contents: 'export const getAdminAccess=()=>{throw Error("Inject access")};', loader: 'ts' }));
    build.onLoad({ filter: /[\\/]model-workbench[\\/]runtime\.ts$/ }, () => ({ contents: 'export const workbenchService=()=>{throw Error("Inject service")};', loader: 'ts' }));
  } }] });
  const compiled = new Module(__filename); compiled.paths = module.paths; compiled._compile(build.outputFiles[0].text, __filename);
  const { handleCandidate, candidateConfig, WorkbenchServiceError, AccessError } = compiled.exports;
  const job = randomUUID(), model = randomUUID(), imp = randomUUID();
  const binding = { submissionId: job, revision: 0, manifestSha256: 'a'.repeat(64), classes: [{ id: randomUUID(), name: 'Untranslated grower label' }] };
  const artifact = { ...binding, version: 1, modelId: model, architecture: 'mobilevit_s', architectureVersion: 'timm-1.0.29', resizeMode: 'stretch', format: 'safetensors', classCount: 1, inputSize: 224, normalization: 'imagenet', weightsBytes: 32, weightsSha256: 'b'.repeat(64) };
  let upstream = [], owners = [], audits = [], accessError, serviceError;
  const dependencies = { access: async () => { if (accessError) throw accessError; return { session: { user: { id: 'owner' } } }; }, service: () => ({ receivedManifest: async (owner, id) => { owners.push([owner, id]); if (serviceError) throw serviceError; return binding; }, auditCandidate: async (...args) => audits.push(args) }), config: () => ({ origin: 'http://127.0.0.1:8001', token: 'fixture-token-never-returned-to-browser' }), fetch: async (url, options) => { upstream.push({ url, options }); return Response.json(url.includes('/classify?') ? { modelId: model, submissionId: job, revision: binding.revision, prediction: { ...binding.classes[0], confidence: 1 }, probabilities: [{ ...binding.classes[0], probability: 1 }] } : { state: 'model_ready', model: artifact }); } };
  const savedOrigin = process.env.BETTER_AUTH_URL; process.env.BETTER_AUTH_URL = 'http://localhost:3000';
  let checks = 0;
  const request = (method, body, headers = {}, query = '') => new Request('http://localhost:3000/api/admin/model-workbench/models/' + job + query, { method, headers: { origin: 'http://localhost:3000', ...headers }, ...(body === undefined ? {} : { body: typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body) }) });
  async function check(req, parts, status, code) { const before = upstream.length; const response = await handleCandidate(req, parts, dependencies); assert.equal(response.status, status); assert.equal(response.headers.get('cache-control'), 'private, no-store'); if (code) { assert.equal((await response.json()).code, code); assert.equal(upstream.length, before); } checks++; return response; }
  try {
    accessError = new AccessError('UNAUTHENTICATED');
    await check(request('GET'), [job, 'model'], 401, 'UNAUTHENTICATED');
    accessError = new AccessError('ADMIN_FORBIDDEN');
    await check(request('POST', artifact), [job, 'imports'], 403, 'ADMIN_FORBIDDEN');
    accessError = null;
    await check(request('POST', artifact, { origin: 'https://evil.example' }), [job, 'imports'], 403, 'ADMIN_FORBIDDEN');
    await check(request('POST', artifact, { 'sec-fetch-site': 'cross-site' }), [job, 'imports'], 403, 'ADMIN_FORBIDDEN');
    serviceError = new WorkbenchServiceError('NOT_FOUND', 404);
    await check(request('GET'), [job, 'model'], 404, 'NOT_FOUND');
    serviceError = new WorkbenchServiceError('SUBMISSION_NOT_RECEIVED', 409);
    await check(request('GET'), [job, 'model'], 409, 'SUBMISSION_NOT_RECEIVED');
    serviceError = null;
    await check(request('GET'), ['bad-id', 'model'], 400, 'INVALID_REQUEST');
    await check(request('POST', '{'), [job, 'imports'], 400, 'INVALID_ARTIFACT');
    await check(request('POST', 'x'.repeat(32 * 1024 + 1)), [job, 'imports'], 413, 'REQUEST_TOO_LARGE');
    await check(request('POST', { ...artifact, classes: [{ ...binding.classes[0], name: 'Wrong label' }] }), [job, 'imports'], 400, 'INVALID_ARTIFACT');
    await check(request('POST', { ...artifact, classCount: 2 }), [job, 'imports'], 400, 'INVALID_ARTIFACT');
    await check(request('POST', artifact), [job, 'imports'], 200);
    assert.deepEqual(JSON.parse(upstream.at(-1).options.body), { artifact, binding }); checks++;
    const efficient = { ...artifact, architecture: 'torchvision.efficientnet_v2_s', architectureVersion: 'torchvision-0.28.0', resizeMode: 'aspectfit-blackpad', weightsBytes: 128 * 1024 * 1024 };
    await check(request('POST', efficient), [job, 'imports'], 200);
    assert.deepEqual(JSON.parse(upstream.at(-1).options.body), { artifact: efficient, binding }); checks++;
    await check(request('POST', { ...efficient, weightsBytes: 129 * 1024 * 1024 }), [job, 'imports'], 400, 'INVALID_ARTIFACT');
    await check(request('POST', { ...artifact, weightsBytes: 64 * 1024 * 1024 }), [job, 'imports'], 200);
    await check(request('POST', { ...artifact, weightsBytes: 64 * 1024 * 1024 + 1 }), [job, 'imports'], 400, 'INVALID_ARTIFACT');
    await check(request('POST', { ...efficient, normalization: 'none' }), [job, 'imports'], 400, 'INVALID_ARTIFACT');
    await check(request('POST', { ...efficient, resizeMode: 'stretch' }), [job, 'imports'], 400, 'INVALID_ARTIFACT');
    await check(request('POST', { ...artifact, resizeMode: 'aspectfit-blackpad' }), [job, 'imports'], 400, 'INVALID_ARTIFACT');
    const missingResize = { ...artifact }; delete missingResize.resizeMode;
    await check(request('POST', missingResize), [job, 'imports'], 400, 'INVALID_ARTIFACT');
    await check(request('PUT', Buffer.alloc(1024 * 1024 + 1)), [job, 'imports', imp, 'chunks', '0'], 413, 'REQUEST_TOO_LARGE');
    await check(request('PUT', Buffer.from([1, 2, 3])), [job, 'imports', imp, 'chunks', '0'], 200);
    await check(request('PUT', Buffer.from([1, 2, 3])), [job, 'imports', imp, 'chunks', '127'], 200);
    await check(request('PUT', Buffer.from([1, 2, 3])), [job, 'imports', imp, 'chunks', '128'], 404, 'NOT_FOUND');
    assert.equal(upstream.at(-1).options.redirect, 'error'); assert.equal(upstream.at(-1).options.cache, 'no-store'); checks++;
    await check(request('POST', '{}'), [job, 'imports', imp, 'finalize'], 200);
    assert.deepEqual(audits.at(-1), ['owner', job, 'import']); checks++;
    await check(request('POST', Buffer.from([1]), { 'content-type': 'image/png' }), [job, 'classify'], 400, 'INVALID_REQUEST');
    await check(request('POST', Buffer.alloc(2 * 1024 * 1024 + 1), { 'content-type': 'image/png' }, '?modelId=' + model), [job, 'classify'], 413, 'REQUEST_TOO_LARGE');
    await check(request('POST', Buffer.from([1]), { 'content-type': 'text/plain' }, '?modelId=' + model), [job, 'classify'], 400, 'INVALID_IMAGE');
    const classified = await check(request('POST', Buffer.from([1, 2]), { 'content-type': 'image/png' }, '?modelId=' + model), [job, 'classify'], 200);
    assert.ok(!(await classified.text()).includes('fixture-token')); assert.ok(owners.every(([owner, id]) => owner === 'owner' && id === job)); checks++;
    for (const url of ['http://example.com', 'https://example.com/other', 'https://user:pass@example.com', 'https://example.com?token=a']) { assert.throws(() => candidateConfig({ WORKBENCH_CANDIDATE_URL: url, WORKBENCH_CANDIDATE_TOKEN: 'a'.repeat(43) })); checks++; }
    console.log(`${checks} candidate HTTP authentication, binding, bounds and proxy checks passed`);
  } finally { if (savedOrigin === undefined) delete process.env.BETTER_AUTH_URL; else process.env.BETTER_AUTH_URL = savedOrigin; }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
