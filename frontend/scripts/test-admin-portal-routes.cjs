const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { loadEnvConfig } = require('@next/env');
const { Client } = require('pg');

const frontend = path.resolve(__dirname, '..');
loadEnvConfig(frontend);
assert.equal(process.env.APP_DATABASE_ENV, 'development', 'Live route test must use Neon development.');
const origin = process.env.TEST_APP_URL || 'http://localhost:3000';
assert.match(origin, /^http:\/\/localhost:\d+$/);
const password = fs.readFileSync(path.resolve(frontend, '../.dev-runtime/phase8/first-admin-password.txt'), 'utf8').trim();
const database = new Client({ connectionString: process.env.DATABASE_URL });
const subscriberEmail = `+phase10-${randomUUID()}@demo.example`;
let visitorId = '';
let subscriberId = '';
let guestCookie = '';
let adminCookie = '';

async function api(pathname, options = {}) {
  return fetch(`${origin}${pathname}`, { redirect: 'manual', ...options, headers: { cookie: adminCookie, ...options.headers } });
}

async function main() {
  await database.connect();
  try {
    for (const endpoint of ['/api/admin/overview', '/api/admin/visitors', '/api/admin/health-profiles', '/api/admin/subscribers', '/api/admin/scans', '/api/admin/audit', '/api/admin/exports?dataset=visitors']) {
      assert.equal((await api(endpoint)).status, 401, `Unauthenticated ${endpoint} must be denied`);
    }
    const login = await fetch(`${origin}/api/auth/sign-in/email`, {
      method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'fruitelligence@gmail.com', password, rememberMe: false }),
    });
    assert.equal(login.status, 200);
    assert.notEqual((await login.json()).twoFactorRedirect, true);
    adminCookie = login.headers.getSetCookie().map((header) => header.split(';')[0]).join('; ');
    assert.ok(adminCookie.includes('session_token'));

    const profile = await fetch(`${origin}/api/profile`, {
      method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ country: 'Pakistan', raw_answers: { diabetes: 'not_sure', hypertension: 'no', anemia: 'yes', constipation: null, weight_management: 'no' }, storage_consent: true }),
    });
    assert.equal(profile.status, 200);
    guestCookie = profile.headers.get('set-cookie').split(';')[0];
    const token = guestCookie.split('=')[1];
    const hash = createHash('sha256').update(token).digest('hex');
    visitorId = (await database.query('select id from visitors where guest_token_hash=$1', [hash])).rows[0].id;
    assert.ok(visitorId);

    const image = fs.readFileSync(path.resolve(frontend, 'public/placeholder-ajwa.jpg'));
    const requestId = randomUUID();
    const form = new FormData();
    form.append('image', new Blob([image], { type: 'image/jpeg' }), 'sample.jpg');
    form.append('request_id', requestId); form.append('capture_mode', 'upload'); form.append('storage_consent', 'true');
    const scan = await fetch(`${origin}/api/classify`, { method: 'POST', headers: { origin, cookie: guestCookie }, body: form });
    assert.equal(scan.status, 200);
    assert.equal(scan.headers.get('x-scan-saved'), 'true');

    subscriberId = (await database.query("insert into subscribers (email, consent_version, source) values ($1, 'newsletter-v1', 'phase10-test') returning id", [subscriberEmail])).rows[0].id;
    const overviewResponse = await api('/api/admin/overview');
    assert.equal(overviewResponse.status, 200);
    assert.match(overviewResponse.headers.get('cache-control') || '', /no-store/);
    const overview = await overviewResponse.json();
    assert.ok(overview.trackedVisitors >= 1 && overview.healthProfiles >= 1 && overview.completedScans >= 1 && overview.subscribers >= 1);
    assert.equal(overview.fruitDistribution.reduce((sum, row) => sum + row.total, 0), overview.completedScans);
    assert.equal(overview.varietyDistribution.reduce((sum, row) => sum + row.total, 0), overview.completedScans);

    const visitors = await (await api(`/api/admin/visitors?search=${visitorId}&page=1&pageSize=1`)).json();
    assert.equal(visitors.total, 1); assert.equal(visitors.items[0].id, visitorId);
    const detail = await (await api(`/api/admin/visitors/${visitorId}`)).json();
    assert.equal(detail.visitor.diabetes, 'not_sure');
    assert.equal(detail.visitor.constipation, null);
    assert.equal(detail.consents.length, 1); assert.equal(detail.visits.length, 1);
    assert.equal(detail.scanTotal, 1);
    const profiles = await (await api(`/api/admin/health-profiles?search=${visitorId}&condition=anemia&answer=yes`)).json();
    assert.equal(profiles.total, 1);
    const scans = await (await api(`/api/admin/scans?visitorId=${visitorId}&pageSize=1`)).json();
    assert.equal(scans.total, 1); assert.equal(scans.items[0].requestId, requestId);
    const exportResponse = await api(`/api/admin/exports?dataset=scans&visitorId=${visitorId}`);
    assert.equal(exportResponse.status, 200);
    assert.match(exportResponse.headers.get('content-type') || '', /text\/csv/);
    assert.ok((await exportResponse.text()).includes(requestId));
    const subscriberCsv = await (await api(`/api/admin/exports?dataset=subscribers&search=${encodeURIComponent(subscriberEmail)}`)).text();
    assert.ok(subscriberCsv.includes(`"'${subscriberEmail}"`), 'CSV must neutralize formula-leading email cells');
    const audit = await (await api('/api/admin/audit?search=dataset_exported')).json();
    assert.ok(audit.total >= 1);

    assert.equal((await api(`/api/admin/visitors/${visitorId}`, { method: 'DELETE', headers: { origin, 'content-type': 'application/json' }, body: '{}' })).status, 400);
    assert.equal((await api(`/api/admin/visitors/${visitorId}`, { method: 'DELETE', headers: { origin, 'content-type': 'application/json' }, body: '{"confirm":true}' })).status, 200);
    visitorId = '';
    assert.equal((await api(`/api/admin/subscribers/${subscriberId}`, { method: 'DELETE', headers: { origin, 'content-type': 'application/json' }, body: '{"confirm":true}' })).status, 200);
    subscriberId = '';
    const page = await api('/admin');
    assert.equal(page.status, 200); assert.ok((await page.text()).includes('admin-portal'));
    console.log('Admin access, filtered totals/details, audits, CSV safety, confirmed deletion, and portal page passed.');
  } finally {
    if (visitorId) await database.query('delete from visitors where id=$1', [visitorId]);
    if (subscriberId) await database.query('delete from subscribers where id=$1', [subscriberId]);
    await database.end();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
