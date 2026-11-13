/* eslint-disable @typescript-eslint/no-require-imports -- Native Node integration runner. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, randomUUID, createHash } = require('node:crypto');
const { spawn } = require('node:child_process');
const { Client } = require('pg');
const sharp = require('sharp');
const { hashPassword } = require('better-auth/crypto');
const { loadEnvConfig } = require('@next/env');

const app = path.resolve(__dirname, '..');
const root = path.resolve(app, '..');
loadEnvConfig(app);
const origin = process.env.TEST_APP_URL || 'http://localhost:3000';
const project = JSON.parse(fs.readFileSync(path.join(app, 'neon.project.json'), 'utf8'));
const address = new URL(process.env.DIRECT_DATABASE_URL);
assert.equal(process.env.APP_DATABASE_ENV, 'development');
assert.equal(address.hostname, project.development.host);
assert.equal(address.pathname, '/' + project.database);
assert.match(origin, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
address.searchParams.set('sslmode', 'verify-full');
const database = new Client({ connectionString: address.toString(), connectionTimeoutMillis: 10000 });
const fixtureId = randomUUID();
const runtimeRoot = path.resolve(root, '.dev-runtime');
const output = path.resolve(runtimeRoot, 'workbench-live-' + fixtureId);
const apiRoot = '/api/admin/model-workbench/submissions';
const workerRoot = '/api/internal/model-workbench/jobs';
const sha = value => createHash('sha256').update(value).digest('hex');
let cookie = '';
let checks = 0;

async function request(route, { method = 'GET', json, bytes, bearer, site = origin, authenticated = true } = {}) {
  const headers = {};
  if (authenticated && cookie) headers.cookie = cookie;
  if (method !== 'GET') headers.origin = site;
  if (bearer) headers.authorization = 'Bearer ' + bearer;
  let body;
  if (json !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(json); }
  if (bytes) { headers['content-type'] = 'application/octet-stream'; body = bytes; }
  return fetch(origin + route, { method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(60000) });
}
async function ok(response, status = 200) {
  assert.equal(response.status, status);
  assert.match(response.headers.get('cache-control') || '', /no-store/);
  return response.json();
}
async function connector(token) {
  const env = {};
  for (const key of ['PATH', 'Path', 'PATHEXT', 'SYSTEMROOT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  Object.assign(env, { WORKBENCH_APP_URL: origin, WORKBENCH_CONNECTOR_TOKEN: token, WORKBENCH_DATA_DIR: output, PYTHONUTF8: '1' });
  // The connector receives neither the owner's nor the application's database credentials.
  await new Promise((resolve, reject) => {
    const child = spawn('python', [path.join(root, 'backend/model_workbench/connector.py'), '--once'], { env, windowsHide: true, stdio: 'ignore' });
    const timeout = setTimeout(() => { child.kill(); reject(new Error('Local connector timed out.')); }, 60000);
    child.once('error', () => { clearTimeout(timeout); reject(new Error('Local connector could not start.')); });
    child.once('exit', code => { clearTimeout(timeout); if (code === 0) resolve(); else reject(new Error('Local connector did not complete.')); });
  });
}

async function main() {
  await database.connect();
  try {
    // An integration run must never consume somebody else's queued dataset.
    const queued = await database.query("SELECT count(*)::int AS total FROM workbench_submissions WHERE status IN ('queued','downloading','failed') AND payload_purged_at IS NULL AND expires_at>now()");
    assert.equal(queued.rows[0].total, 0, 'Finish existing development transfers before running this fixture.');
    const email = `workbench-${fixtureId}@demo.example`;
    await database.query('INSERT INTO "user" (id,name,email,email_verified) VALUES($1,$2,$3,true)', [fixtureId, 'Workbench integration fixture', email]);
    await database.query('INSERT INTO admin_accounts(user_id,enabled,pattern_hash) VALUES($1,true,$2)', [fixtureId, await hashPassword('1-2-3-6-9-8')]);
    assert.equal((await request(apiRoot, { authenticated: false })).status, 401); checks++;
    const login = await request('/api/auth/admin-pattern/sign-in', { method: 'POST', authenticated: false, json: { email, pattern: [1, 2, 3, 6, 9, 8] } });
    assert.equal(login.status, 200);
    cookie = login.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
    assert.ok(cookie.includes('session_token')); checks++;
    const originals = [
      await sharp(randomBytes(600 * 600 * 3), { raw: { width: 600, height: 600, channels: 3 } }).png().toBuffer(),
      await sharp({ create: { width: 64, height: 64, channels: 3, background: 'green' } }).png().toBuffer(),
    ];
    assert.ok(originals[0].length > 1048576);
    const manifest = { version: 1, draftId: randomUUID(), revision: 1, varieties: originals.map((bytes, index) => ({
      id: randomUUID(), name: index ? 'Fixture Aseel' : 'Fixture Ajwa',
      images: [{ id: randomUUID(), name: `fixture-${index}.png`, type: 'image/png', size: bytes.length,
        width: index ? 64 : 600, height: index ? 64 : 600, sha256: sha(bytes) }],
    })) };
    const created = await Promise.all([0, 1].map(async () => ok(await request(apiRoot, { method: 'POST', json: manifest }), 201)));
    const jobId = created[0].job.id;
    assert.equal(created[1].job.id, jobId); checks++;
    const base = apiRoot + '/' + jobId;
    assert.equal((await request(base + '/finalize', { method: 'POST', json: {}, site: 'https://invalid.example' })).status, 403); checks++;
    for (let imageIndex = 0; imageIndex < originals.length; imageIndex++) {
      const image = manifest.varieties[imageIndex].images[0];
      const original = originals[imageIndex];
      for (let start = 0, index = 0; start < original.length; start += 1048576, index++) {
        const route = `${base}/images/${image.id}/chunks/${index}`;
        const bytes = original.subarray(start, start + 1048576);
        if (imageIndex === 0 && index === 0) {
          await Promise.all([0, 1].map(async () => ok(await request(route, { method: 'PUT', bytes }))));
          assert.equal((await request(route, { method: 'PUT', bytes: Buffer.alloc(bytes.length) })).status, 409); checks++;
        } else await ok(await request(route, { method: 'PUT', bytes }));
      }
      await ok(await request(`${base}/images/${image.id}/validate`, { method: 'POST', json: {} }));
    }
    const uploaded = await ok(await request(base));
    assert.equal(uploaded.job.uploadedBytes, originals.reduce((sum, bytes) => sum + bytes.length, 0)); checks++;
    const finalized = await ok(await request(base + '/finalize', { method: 'POST', json: {} }));
    assert.equal(finalized.job.status, 'queued'); assert.equal(finalized.job.receivedAt, null);
    const estimatedReadyAt = Date.parse(finalized.job.estimatedReadyAt);
    assert.ok(Number.isFinite(estimatedReadyAt));
    assert.ok(Math.abs(estimatedReadyAt - Date.parse(finalized.serverNow) - 45 * 60 * 1000) < 5000); checks++;
    const fresh = await ok(await request(apiRoot));
    assert.ok(fresh.jobs.some(job => job.id === jobId && job.status === 'queued')); checks++;
    assert.equal((await request(workerRoot + '/claim', { method: 'POST', json: {} })).status, 401); checks++;
    const config = JSON.parse(fs.readFileSync(path.join(root, 'backend/model_workbench/.connector.local.json'), 'utf8'));
    const claims = await Promise.all([0, 1].map(async () => ok(await request(workerRoot + '/claim', { method: 'POST', json: {}, bearer: config.token }))));
    assert.equal(claims.filter(item => item.job).length, 1); checks++;
    const claim = claims.find(item => item.job).job;
    assert.equal(claim.jobId, jobId);
    const failed = await ok(await request(workerRoot + '/' + jobId + '/failure', { method: 'POST', bearer: config.token, json: { leaseId: claim.leaseId } }));
    assert.equal(failed.job.status, 'failed'); checks++;
    await connector(config.token);
    const received = await ok(await request(base));
    assert.equal(received.job.status, 'received');
    assert.equal(received.job.estimatedReadyAt, finalized.job.estimatedReadyAt);
    assert.ok(received.job.receivedAt); checks++;
    const ready = path.join(output, 'ready', jobId);
    for (let index = 0; index < originals.length; index++) {
      const variety = manifest.varieties[index];
      const file = fs.readFileSync(path.join(ready, 'images', variety.id, variety.images[0].id + '.png'));
      assert.equal(sha(file), sha(originals[index]));
    }
    const local = JSON.parse(fs.readFileSync(path.join(ready, 'manifest.json'), 'utf8'));
    assert.deepEqual(local.manifest.varieties.map(variety => variety.name), manifest.varieties.map(variety => variety.name)); checks++;
    console.log(`${checks} live handoff checks passed: authenticated website -> Neon -> local connector, exact originals and receipt-based estimate.`);
  } finally {
    await database.query('DELETE FROM admin_audit_logs WHERE actor_user_id=$1', [fixtureId]);
    await database.query('DELETE FROM "user" WHERE id=$1', [fixtureId]);
    await database.end();
    if (path.dirname(output) !== runtimeRoot || !path.basename(output).startsWith('workbench-live-')) throw new Error('Unsafe fixture cleanup path.');
    fs.rmSync(output, { recursive: true, force: true });
  }
}
main().catch(error => {
  // Native database errors may contain SQL parameters; do not print them.
  console.error(error.code === 'ERR_ASSERTION' ? `Live workbench assertion failed: ${error.message}` : 'Live workbench verification failed; fixtures were cleaned up. Check local services and development configuration.');
  process.exitCode = 1;
});
