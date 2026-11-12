const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const { randomUUID } = require('node:crypto');
const { build } = require('esbuild');
const { PGlite } = require('@electric-sql/pglite');
const { drizzle } = require('drizzle-orm/pglite');
const { migrate } = require('drizzle-orm/pglite/migrator');

async function loadService(entry = '../src/lib/collection/service.ts') {
  const output = await build({
    entryPoints: [path.join(__dirname, entry)],
    bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external',
    plugins: [{ name: 'isolated-database', setup(builder) {
      builder.onResolve({ filter: /^server-only$/ }, () => ({ path: 'empty', namespace: 'fixture' }));
      builder.onResolve({ filter: /^@\/lib\/db$/ }, () => ({ path: 'database', namespace: 'fixture' }));
      builder.onResolve({ filter: /^(?:@\/lib\/auth\/access|\.\/access)$/ }, () => ({ path: 'auth', namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, (args) => ({
        contents: args.path === 'auth' ? 'export async function getCurrentAccount() { if(globalThis.__authFailure) throw new Error("Auth unavailable"); return globalThis.__currentAccount ?? null; }' : args.path === 'database' ? 'export function getDb() { if (!globalThis.__guestDatabase) throw new Error("Database unavailable"); return globalThis.__guestDatabase; }' : '', loader: 'js',
      }));
    } }],
  });
  const filename = path.join(__dirname, 'public-guest-fixture.cjs');
  const compiled = new Module(filename, module);
  compiled.filename = filename;
  compiled.paths = Module._nodeModulePaths(__dirname);
  compiled._compile(output.outputFiles[0].text, filename);
  return compiled.exports;
}

async function main() {
  const client = new PGlite();
  const db = drizzle(client);
  const service = await loadService();
  const input = { country: 'Pakistan', diabetes: 'yes', hypertension: 'no', anemia: null, constipation: null, weightManagement: 'not_sure' };
  const prediction = { is_date: true, variety: 'Aseel', confidence: 95 };
  const legacy = new Request('http://localhost:3000/api/profile', { headers: { cookie: 'better-auth.session_token=legacy-visitor-session' } });
  try {
    await migrate(db, { migrationsFolder: path.join(__dirname, '../drizzle') });
    const userId = randomUUID();
    await client.query('INSERT INTO "user" (id,name,email,email_verified) VALUES ($1,$2,$3,true)', [userId, 'Legacy visitor', 'legacy@demo.example']);
    const visitor = (await client.query("INSERT INTO visitors (user_id,locale) VALUES ($1,'en') RETURNING id", [userId])).rows[0];
    await client.query("INSERT INTO consents (visitor_id,purpose,policy_version) VALUES ($1,'health_history','health-history-v1')", [visitor.id]);
    await client.query("INSERT INTO health_profiles (visitor_id,diabetes,questionnaire_version) VALUES ($1,'yes','health-v1')", [visitor.id]);
    // No storage identity: reads and scans are database independent. Session-only
    // saves also bypass auth and storage when a legacy cookie is present.
    assert.deepEqual(await service.getProfile(new Request(legacy.url)), { exists: false, saved: false, account: false });
    assert.equal((await service.saveProfile(legacy, input, false)).data.saved, false);
    assert.deepEqual(await service.recordScan(new Request(legacy.url), randomUUID(), 'upload', prediction), { saved: false, setCookie: null });
    assert.equal((await client.query('SELECT * FROM health_profiles')).rows.length, 1);
    globalThis.__guestDatabase = db;
    const saved = await service.saveProfile(legacy, input, true);
    assert.equal(saved.data.saved, true);
    assert.equal(saved.data.account, false);
    assert.match(saved.setCookie, /^fyp_guest=[a-f0-9]{64};/);
    const guest = new Request(legacy.url, { headers: { cookie: `${legacy.headers.get('cookie')}; ${saved.setCookie.split(';')[0]}` } });
    const stored = await service.getProfile(guest);
    assert.equal(stored.saved, true);
    assert.equal(stored.account, false);
    const guests = (await client.query('SELECT * FROM visitors WHERE user_id IS NULL')).rows;
    assert.equal(guests.length, 1, 'Explicit guest storage creates a separate anonymous visitor');
    assert.equal((await service.recordScan(guest, randomUUID(), 'upload', prediction)).saved, true);
    assert.equal((await client.query('SELECT * FROM scans WHERE visitor_id=$1', [visitor.id])).rows.length, 0, 'Legacy account history is untouched');
    const expired = await service.withdrawGuestStorage(guest);
    assert.match(expired, /Max-Age=0/);
    assert.equal((await service.getProfile(guest)).saved, false);
    assert.equal((await client.query('SELECT * FROM visitors WHERE user_id=$1', [userId])).rows.length, 1, 'Guest withdrawal preserves existing account records');
    assert.equal((await client.query('SELECT * FROM health_profiles WHERE visitor_id=$1', [visitor.id])).rows.length, 1);
    assert.equal((await client.query('SELECT * FROM visitors WHERE user_id IS NULL')).rows.length, 0);
    assert.equal((await client.query('SELECT * FROM scans')).rows.length, 0, 'Guest withdrawal cascades its scans');
    await testAccounts(client, db, service, userId, legacy, input, prediction);
    console.log('Account and guest privacy passed: identity precedence, explicit consent, session-only independence, isolated ownership, confirmation freshness, renewal, admin protection and deletion cascades.');
  } finally { delete globalThis.__guestDatabase; delete globalThis.__currentAccount; delete globalThis.__authFailure; await client.close(); }
}

async function testAccounts(client, db, service, userId, legacy, input, prediction) {
  const account = await loadService('../src/lib/auth/account-service.ts');
  const sessionId = randomUUID();
  const visitor = (await client.query('SELECT * FROM visitors WHERE user_id=$1', [userId])).rows[0];
  const guestSave = await service.saveProfile(new Request(legacy.url), input, true);
  const both = new Request(legacy.url, { headers: { cookie: `${legacy.headers.get('cookie')}; ${guestSave.setCookie.split(';')[0]}` } });
  const anonymous = (await client.query('SELECT * FROM visitors WHERE user_id IS NULL')).rows[0];
  await client.query("INSERT INTO account (id,account_id,provider_id,user_id,updated_at) VALUES ($1,$2,'google',$2,now())", [randomUUID(), userId]);
  await client.query("INSERT INTO session (id,token,user_id,expires_at,updated_at) VALUES ($1,$2,$3,now()+interval '1 hour',now())", [sessionId, randomUUID(), userId]);
  globalThis.__currentAccount = { user: { id: userId, name: 'Legacy visitor', email: 'legacy@demo.example', emailVerified: true }, session: { id: sessionId } };
  assert.equal((await service.getProfile(both)).account, true);
  const accountSave = await service.saveProfile(both, { ...input, country: 'Oman' }, true);
  assert.equal(accountSave.data.account, true);
  assert.equal(accountSave.setCookie, null, 'Account persistence does not create or merge guest identities');
  assert.equal((await service.recordScan(both, randomUUID(), 'upload', prediction)).saved, true);
  assert.equal((await client.query('SELECT * FROM scans WHERE visitor_id=$1', [visitor.id])).rows.length, 1);
  assert.equal((await client.query('SELECT country FROM health_profiles WHERE visitor_id=$1', [anonymous.id])).rows[0].country, 'Pakistan', 'Account writes leave guest history untouched');
  const conflictingId = randomUUID();
  await service.recordScan(new Request(legacy.url, { headers: { cookie: guestSave.setCookie.split(';')[0] } }), conflictingId, 'upload', prediction);
  await assert.rejects(service.recordScan(both, conflictingId, 'upload', prediction), { code: 'SCAN_ID_CONFLICT' });
  await client.query("UPDATE consents SET policy_version='obsolete-policy' WHERE visitor_id=$1", [visitor.id]);
  await assert.rejects(service.saveProfile(both, input, true), { code: 'CONSENT_REQUIRED' });
  await assert.rejects(service.recordScan(both, randomUUID(), 'upload', prediction), { code: 'CONSENT_REQUIRED' });
  await client.query("UPDATE consents SET policy_version='health-history-v1' WHERE visitor_id=$1", [visitor.id]);
  globalThis.__authFailure = true;
  delete globalThis.__guestDatabase;
  assert.equal((await service.saveProfile(both, input, false)).data.saved, false, 'Session-only choice bypasses auth and DB with both cookies');
  assert.equal((await service.getProfile(new Request(legacy.url))).saved, false);
  globalThis.__guestDatabase = db;
  delete globalThis.__authFailure;
  await client.query("UPDATE session SET created_at=now()-interval '6 minutes',updated_at=now() WHERE id=$1", [sessionId]);
  await assert.rejects(account.withdrawConsent(db, both.headers, ''), { code: 'REAUTHENTICATION_REQUIRED' });
  await client.query("UPDATE session SET created_at=now()-interval '5 minutes' WHERE id=$1", [sessionId]);
  await assert.rejects(account.withdrawConsent(db, both.headers, ''), { code: 'REAUTHENTICATION_REQUIRED' });
  await client.query("UPDATE session SET created_at=now()+interval '1 minute' WHERE id=$1", [sessionId]);
  await assert.rejects(account.withdrawConsent(db, both.headers, ''), { code: 'REAUTHENTICATION_REQUIRED' });
  await client.query('UPDATE session SET created_at=now() WHERE id=$1', [sessionId]);
  await account.withdrawConsent(db, both.headers, '');
  assert.equal((await client.query('SELECT * FROM scans WHERE visitor_id=$1', [visitor.id])).rows.length, 0, 'Withdrawal cascades account scans');
  for (const action of [() => service.getProfile(both), () => service.saveProfile(both, input, true), () => service.recordScan(both, randomUUID(), 'upload', prediction)]) {
    await assert.rejects(action(), { code: 'CONSENT_REQUIRED' });
  }
  assert.equal((await client.query('SELECT * FROM visitors WHERE user_id IS NULL')).rows.length, 1, 'Withdrawn account cannot fall back to guest storage');
  await account.renewConsent(db, both.headers, 'en');
  await account.renewConsent(db, both.headers, 'en');
  assert.equal((await account.accountSummary(db, both.headers)).hasStorageConsent, true);
  const summaryRoute = await loadService('../src/app/api/account/route.ts');
  const consentRoute = await loadService('../src/app/api/account/consent/route.ts');
  const summaryResponse = await summaryRoute.GET(both);
  assert.equal(summaryResponse.status, 200);
  assert.match(summaryResponse.headers.get('cache-control'), /no-store/);
  const mutation = (origin, payload) => new Request('http://localhost:3000/api/account/consent', {
    method: 'POST', headers: { origin, 'content-type': 'application/json', cookie: both.headers.get('cookie') }, body: JSON.stringify(payload),
  });
  assert.equal((await consentRoute.POST(mutation('https://attacker.example', { accepted: true, policyVersion: 'health-history-v1' }))).status, 403);
  assert.equal((await consentRoute.POST(mutation('http://localhost:3000', { accepted: false, policyVersion: 'health-history-v1' }))).status, 400);
  assert.equal((await consentRoute.POST(mutation('http://localhost:3000', { accepted: true, policyVersion: 'obsolete' }))).status, 400);
  assert.equal((await consentRoute.POST(mutation('http://localhost:3000', { accepted: true, policyVersion: 'health-history-v1' }))).status, 200);
  const renewed = (await client.query('SELECT * FROM visitors WHERE user_id=$1', [userId])).rows[0];
  assert.equal((await client.query('SELECT * FROM consents WHERE visitor_id=$1', [renewed.id])).rows.length, 1, 'Renewal is idempotent');
  await client.query('INSERT INTO admin_accounts (user_id) VALUES ($1)', [userId]);
  assert.equal((await account.accountSummary(db, both.headers)).hasStorageConsent, false, 'Administrator auth never grants public health consent');
  await assert.rejects(account.deleteAccount(db, both.headers, ''), { code: 'ADMIN_ACCOUNT_PROTECTED' });
  await assert.rejects(account.renewConsent(db, both.headers, 'en'), { code: 'ADMIN_ACCOUNT_PROTECTED' });
  assert.equal((await service.getProfile(both)).account, false, 'Administrator sessions use only explicit guest storage');
  assert.equal((await service.getProfile(legacy)).saved, false, 'Administrator cookie alone authorizes no health reads');
  await client.query('DELETE FROM admin_accounts WHERE user_id=$1', [userId]);
  const otherId = randomUUID();
  await client.query('INSERT INTO "user" (id,name,email,email_verified) VALUES ($1,\'Other\',\'other@demo.example\',true)', [otherId]);
  await account.deleteAccount(db, both.headers, '');
  assert.equal((await client.query('SELECT * FROM "user" WHERE id=$1', [otherId])).rows.length, 1, 'Account deletion is scoped to authenticated owner');
  assert.equal((await client.query('SELECT * FROM visitors WHERE user_id=$1', [userId])).rows.length, 0);
  assert.equal((await client.query('SELECT * FROM session WHERE user_id=$1', [userId])).rows.length, 0);
  assert.equal((await client.query('SELECT * FROM visitors WHERE id=$1', [anonymous.id])).rows.length, 1, 'Account deletion never merges or deletes guest history');
  globalThis.__currentAccount = null;
  assert.equal((await summaryRoute.GET(both)).status, 401, 'Account summary requires an eligible authenticated identity');
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
