const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const { randomUUID } = require('node:crypto');
const { build } = require('esbuild');
const { PGlite } = require('@electric-sql/pglite');
const { drizzle } = require('drizzle-orm/pglite');
const { migrate } = require('drizzle-orm/pglite/migrator');

async function load(entry) {
  const output = await build({
    entryPoints: [path.join(__dirname, entry)], bundle: true, write: false,
    platform: 'node', format: 'cjs', packages: 'external',
    plugins: [{ name: 'fixtures', setup(builder) {
      builder.onResolve({ filter: /^server-only$/ }, () => ({ path: 'empty', namespace: 'fixture' }));
      builder.onResolve({ filter: /^@\/lib\/db$/ }, () => ({ path: 'database', namespace: 'fixture' }));
      builder.onResolve({ filter: /^(?:@\/lib\/auth\/access|\.\/access)$/ }, () => ({ path: 'auth', namespace: 'fixture' }));
      builder.onResolve({ filter: /^\.\/server$/ }, () => ({ path: 'server', namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, (args) => ({ loader: 'js', contents:
        args.path === 'database' ? 'export function getDb(){return globalThis.__progressDb}' :
        args.path === 'auth' ? 'export async function getCurrentAccount(){return globalThis.__progressAccount ?? null}' :
        args.path === 'server' ? 'export function getAuth(){return globalThis.__progressAuth}' : '',
      }));
    } }],
  });
  const filename = path.join(__dirname, 'progress-fixture.cjs');
  const compiled = new Module(filename, module);
  compiled.filename = filename;
  compiled.paths = Module._nodeModulePaths(__dirname);
  compiled._compile(output.outputFiles[0].text, filename);
  return compiled.exports;
}

async function main() {
  const client = new PGlite();
  const db = drizzle(client);
  globalThis.__progressDb = db;
  try {
    await migrate(db, { migrationsFolder: path.join(__dirname, '../drizzle') });
    const progress = await load('../src/app/api/account/progress/route.ts');
    const account = await load('../src/lib/auth/account-service.ts');
    const passwordRoute = await load('../src/app/api/account/password/route.ts');
    const { hashPassword } = await import('better-auth/crypto');
    const password = 'Owner-password-123!';
    const owner = randomUUID();
    const other = randomUUID();
    const authOwner = (id) => ({ user: { id, name: 'Owner', username: 'owner', email: 'secret@accounts.invalid', emailVerified: false }, session: { id: randomUUID() } });
    for (const id of [owner, other]) {
      await client.query('INSERT INTO "user" (id,name,email,email_verified) VALUES ($1,$2,$3,false)', [id, 'Owner', `${id}@accounts.invalid`]);
      await client.query("INSERT INTO account (id,account_id,provider_id,user_id,password,updated_at) VALUES ($1,$2,'credential',$2,$3,now())", [randomUUID(), id, await hashPassword(password)]);
    }
    const request = (query = '') => new Request(`http://localhost:3000/api/account/progress${query}`, { headers: { cookie: 'fyp_guest=unrelated; better-auth.session_token=fixture' } });
    assert.equal((await progress.GET(request())).status, 401);
    globalThis.__progressAccount = authOwner(owner);
    let response = await progress.GET(request());
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.deepEqual((await response.json()).totals, { total: 0, accepted: 0, unrecognized: 0 });
    assert.equal((await client.query('SELECT * FROM visitors')).rows.length, 0, 'Reading expired/empty progress cannot recreate consent');
    const visitor = (await client.query('INSERT INTO visitors(user_id) VALUES($1) RETURNING id', [owner])).rows[0].id;
    const otherVisitor = (await client.query('INSERT INTO visitors(user_id) VALUES($1) RETURNING id', [other])).rows[0].id;
    for (const visitorId of [visitor, otherVisitor]) {
      await client.query("INSERT INTO consents(visitor_id,purpose,policy_version) VALUES($1,'health_history','health-history-v1')", [visitorId]);
      await client.query("INSERT INTO health_profiles(visitor_id,country,questionnaire_version) VALUES($1,$2,'health-v1')", [visitorId, visitorId === visitor ? 'Pakistan' : 'private-other-country']);
      const visit = (await client.query("INSERT INTO visitor_sessions(visitor_id,environment) VALUES($1,'development') RETURNING id", [visitorId])).rows[0].id;
      for (let index = 0; index < 5; index++) {
        await client.query("INSERT INTO scans(visitor_id,visitor_session_id,request_id,capture_mode,fruit_type,variety,confidence,outcome,created_at) VALUES($1,$2,$3,'upload','date',$4,90,$5,$6)",
          [visitorId, visit, randomUUID(), visitorId === visitor ? `Variety-${index}` : 'secret-other-variety', index % 2 ? 'unrecognized' : 'accepted', new Date(Date.now() - (5 - index) * 60_000)]);
      }
    }
    response = await progress.GET(request(`?page=1&pageSize=2&userId=${other}`));
    const first = await response.json();
    assert.deepEqual(first.totals, { total: 5, accepted: 3, unrecognized: 2 });
    assert.equal(first.profile.country, 'Pakistan');
    assert.equal(first.history[0].variety, 'Variety-4');
    assert.equal(first.history.length, 2);
    assert.equal(first.totalPages, 3);
    assert.ok(first.lastActivityAt && first.lastScanAt);
    const second = await (await progress.GET(request('?page=2&pageSize=2'))).json();
    assert.equal(second.history[0].variety, 'Variety-2');
    assert.ok(!second.history.some((row) => first.history.some((prior) => prior.id === row.id)));
    assert.deepEqual((await (await progress.GET(request('?page=20'))).json()).history, []);
    for (const query of ['?page=0', '?page=-1', '?page=1.2', '?pageSize=51', '?page=99999999999999999999']) {
      assert.equal((await progress.GET(request(query))).status, 400);
    }
    const summary = await account.accountSummary(db, new Headers());
    assert.equal(summary.username, 'owner');
    assert.ok(!('email' in summary) && !('emailVerified' in summary));
    assert.ok(!JSON.stringify(first).includes('secret'));
    globalThis.__progressAccount = authOwner(other);
    assert.equal((await (await progress.GET(request())).json()).profile.country, 'private-other-country');
    globalThis.__progressAccount = authOwner(owner);
    await client.query("UPDATE consents SET policy_version='obsolete' WHERE visitor_id=$1", [visitor]);
    assert.equal((await (await progress.GET(request())).json()).profile, null, 'An obsolete grant does not reveal retained records');
    await client.query("UPDATE consents SET policy_version='health-history-v1' WHERE visitor_id=$1", [visitor]);
    await assert.rejects(account.withdrawConsent(db, new Headers(), 'wrong-password'), { code: 'INVALID_PASSWORD' });
    assert.equal((await client.query('SELECT * FROM scans WHERE visitor_id=$1', [visitor])).rows.length, 5);
    await account.withdrawConsent(db, new Headers(), password);
    assert.equal((await (await progress.GET(request())).json()).totals.total, 0);
    assert.equal((await client.query('SELECT * FROM scans WHERE visitor_id=$1', [otherVisitor])).rows.length, 5);
    assert.equal((await client.query('SELECT * FROM visitors WHERE user_id=$1', [owner])).rows.length, 0);
    await client.query('INSERT INTO admin_accounts(user_id) VALUES($1)', [owner]);
    assert.equal((await progress.GET(request())).status, 403);
    await client.query('DELETE FROM admin_accounts WHERE user_id=$1', [owner]);
    let changeCalls = 0;
    globalThis.__progressAuth = { api: { changePassword: async (input) => {
      changeCalls++;
      assert.equal(input.body.currentPassword, password);
      assert.equal(input.body.revokeOtherSessions, true);
      return Response.json({ token: 'secret', user: { email: 'secret@accounts.invalid' } }, { headers: { 'set-cookie': 'better-auth.session_token=replacement; HttpOnly' } });
    } } };
    const change = (origin, currentPassword = password) => new Request('http://localhost:3000/api/account/password', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ currentPassword, newPassword: 'New-owner-password-123!' }) });
    assert.equal((await passwordRoute.POST(change('https://attacker.example'))).status, 403);
    assert.equal((await passwordRoute.POST(change('http://localhost:3000', 'wrong-password'))).status, 403);
    response = await passwordRoute.POST(change('http://localhost:3000'));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { changed: true });
    assert.equal(changeCalls, 1);
    assert.match(response.headers.get('set-cookie'), /replacement/);
    assert.match(response.headers.get('cache-control'), /no-store/);
    console.log('Progress passed: migrated owner isolation, totals, pagination, consent/retention emptiness, password confirmation, private summaries, CSRF and filtered password responses.');
  } finally {
    delete globalThis.__progressDb; delete globalThis.__progressAccount; delete globalThis.__progressAuth;
    await client.close();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
