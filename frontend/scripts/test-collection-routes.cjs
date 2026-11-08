const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { loadEnvConfig } = require('@next/env');
const { Client } = require('pg');

loadEnvConfig(path.resolve(__dirname, '..'));
const origin = process.env.TEST_APP_URL || 'http://localhost:3000';
const database = new Client({ connectionString: process.env.DATABASE_URL });
let guestCookie = '';

async function postProfile(storageConsent) {
  return fetch(`${origin}/api/profile`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', cookie: guestCookie },
    body: JSON.stringify({ country: 'Pakistan', raw_answers: {
      diabetes: 'not_sure', hypertension: 'no', anemia: 'yes', constipation: null, weight_management: 'no',
    }, storage_consent: storageConsent }),
  });
}

async function scan(requestId) {
  const image = fs.readFileSync(path.resolve(__dirname, '../public/placeholder-ajwa.jpg'));
  const form = new FormData();
  form.append('image', new Blob([image], { type: 'image/jpeg' }), 'sample.jpg');
  form.append('request_id', requestId);
  form.append('capture_mode', 'upload');
  form.append('storage_consent', 'true');
  return fetch(`${origin}/api/classify`, { method: 'POST', headers: { origin, cookie: guestCookie }, body: form });
}

async function main() {
  await database.connect();
  try {
    const sessionOnly = await postProfile(false);
    assert.equal(sessionOnly.status, 200);
    assert.equal((await sessionOnly.json()).saved, false);
    assert.equal(sessionOnly.headers.get('set-cookie'), null);

    const stored = await postProfile(true);
    assert.equal(stored.status, 200);
    const storedBody = await stored.json();
    assert.equal(storedBody.saved, true);
    assert.equal(storedBody.raw_answers.diabetes, 'not_sure');
    assert.equal(storedBody.raw_answers.constipation, null);
    guestCookie = stored.headers.get('set-cookie')?.split(';')[0] || '';
    assert.match(guestCookie, /^fyp_guest=/);

    const reread = await fetch(`${origin}/api/profile`, { headers: { cookie: guestCookie } });
    assert.equal(reread.status, 200);
    assert.equal((await reread.json()).raw_answers.anemia, 'yes');

    const requestId = randomUUID();
    const first = await scan(requestId);
    assert.equal(first.status, 200);
    assert.equal(first.headers.get('x-scan-saved'), 'true');
    const firstBody = await first.json();
    assert.ok(firstBody.variety || firstBody.is_date === false || firstBody.error === 'non_date');
    const second = await scan(requestId);
    assert.equal(second.status, 200);
    assert.equal(second.headers.get('x-scan-saved'), 'true');
    const count = await database.query('select count(*)::integer as count from scans where request_id=$1', [requestId]);
    assert.equal(count.rows[0].count, 1);

    const erase = await fetch(`${origin}/api/profile`, {
      method: 'DELETE', headers: { origin, 'content-type': 'application/json', cookie: guestCookie }, body: '{}',
    });
    assert.equal(erase.status, 200);
    const cleared = await database.query('select count(*)::integer as count from scans where request_id=$1', [requestId]);
    assert.equal(cleared.rows[0].count, 0);
    guestCookie = '';
    console.log('Guest session-only, consented profile, manual scan retry deduplication, and cascading withdrawal passed.');
  } finally {
    if (guestCookie) await fetch(`${origin}/api/profile`, {
      method: 'DELETE', headers: { origin, 'content-type': 'application/json', cookie: guestCookie }, body: '{}',
    }).catch(() => {});
    await database.end();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
