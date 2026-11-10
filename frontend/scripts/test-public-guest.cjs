const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const { randomUUID } = require('node:crypto');
const { build } = require('esbuild');
const { PGlite } = require('@electric-sql/pglite');
const { drizzle } = require('drizzle-orm/pglite');
const { migrate } = require('drizzle-orm/pglite/migrator');

async function loadService() {
  const output = await build({
    entryPoints: [path.join(__dirname, '../src/lib/collection/service.ts')],
    bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external',
    plugins: [{ name: 'isolated-database', setup(builder) {
      builder.onResolve({ filter: /^server-only$/ }, () => ({ path: 'empty', namespace: 'fixture' }));
      builder.onResolve({ filter: /^@\/lib\/db$/ }, () => ({ path: 'database', namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, (args) => ({
        contents: args.path === 'database' ? 'export function getDb() { if (!globalThis.__guestDatabase) throw new Error("Database unavailable"); return globalThis.__guestDatabase; }' : '', loader: 'js',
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
    // No guest storage choice: reads, session-only saves and scans work without
    // any database access, even when a legacy auth cookie is present.
    assert.deepEqual(await service.getProfile(legacy), { exists: false, saved: false, account: false });
    assert.equal((await service.saveProfile(legacy, input, false)).data.saved, false);
    assert.deepEqual(await service.recordScan(legacy, randomUUID(), 'upload', prediction), { saved: false, setCookie: null });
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
    console.log('Public guest privacy passed: no implicit account storage, DB-independent session-only use, explicit guest consent and isolated withdrawal.');
  } finally { delete globalThis.__guestDatabase; await client.close(); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
