const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const { randomUUID } = require('node:crypto');
const { build } = require('esbuild');
const { PGlite } = require('@electric-sql/pglite');
const { drizzle } = require('drizzle-orm/pglite');
const { migrate } = require('drizzle-orm/pglite/migrator');
const { hashPassword } = require('better-auth/crypto');

// Exercise the real account service and SQL against an isolated database. Only
// cookie authentication is replaced; stored session freshness is never mocked.
async function loadService() {
  const output = await build({
    entryPoints: [path.join(__dirname, '../src/lib/auth/account-service.ts')],
    bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external',
    plugins: [{ name: 'fixture-authentication', setup(builder) {
      builder.onResolve({ filter: /^\.\/access$/ }, () => ({ path: 'fixture-access', namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
        contents: 'export async function getCurrentAccount() { return globalThis.__accountConfirmationFixture; }', loader: 'js',
      }));
    } }],
  });
  const filename = path.join(__dirname, 'account-confirmation-fixture.cjs');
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
  const headers = new Headers();
  const password = 'Fictional-test-password-42!';
  const passwordHash = await hashPassword(password);

  async function fixture({ age = 0, verified = true, provider = 'google', credential = false, admin = false } = {}) {
    const id = randomUUID();
    const sessionId = randomUUID();
    await client.query('insert into "user" (id, name, email, email_verified) values ($1, $2, $3, $4)', [id, 'Fictional account fixture', `${id}@demo.example`, verified]);
    if (provider) await client.query('insert into account (id, account_id, provider_id, user_id, updated_at) values ($1, $2, $3, $2, now())', [randomUUID(), id, provider]);
    if (credential) await client.query("insert into account (id, account_id, provider_id, user_id, password, updated_at) values ($1, $2, 'credential', $2, $3, now())", [randomUUID(), id, passwordHash]);
    await client.query('insert into session (id, token, user_id, expires_at, created_at, updated_at) values ($1, $2, $3, $4, $5, now())', [sessionId, randomUUID(), id, new Date(Date.now() + 3_600_000), new Date(Date.now() - age)]);
    await client.query("insert into visitors (user_id, locale) values ($1, 'en')", [id]);
    await client.query("insert into consents (visitor_id, purpose, policy_version) select id, 'health_history', 'health-history-v1' from visitors where user_id=$1", [id]);
    if (admin) await client.query('insert into admin_accounts (user_id, enabled) values ($1, true)', [id]);
    // Deliberately return fresh/verified cookie data even for stale/unverified
    // fixtures, proving the service checks the authoritative database values.
    globalThis.__accountConfirmationFixture = { user: { id, name: 'Fixture', email: `${id}@demo.example`, emailVerified: true }, session: { id: sessionId, createdAt: new Date() } };
    return id;
  }
  async function exists(table, column, id) {
    return (await client.query(`select count(*)::integer as count from ${table} where ${column}=$1`, [id])).rows[0].count > 0;
  }
  async function denied(action, code) {
    await assert.rejects(action, (error) => error.code === code && error.status === 403);
  }

  try {
    await migrate(db, { migrationsFolder: path.join(__dirname, '../drizzle') });
    let id = await fixture();
    assert.equal((await service.accountSummary(db, headers)).hasPassword, false);
    await service.withdrawConsent(db, headers, '');
    assert.equal(await exists('visitors', 'user_id', id), false);
    assert.equal(await exists('"user"', 'id', id), true);

    id = await fixture();
    await service.deleteAccount(db, headers, '');
    assert.equal(await exists('"user"', 'id', id), false);
    assert.equal(await exists('visitors', 'user_id', id), false);

    for (const options of [{ age: 6 * 60_000 }, { verified: false }, { provider: 'other' }, { provider: null }, { age: -60_000 }]) {
      id = await fixture(options);
      await denied(() => service.withdrawConsent(db, headers, ''), 'REAUTHENTICATION_REQUIRED');
      await denied(() => service.deleteAccount(db, headers, ''), 'REAUTHENTICATION_REQUIRED');
      assert.equal(await exists('visitors', 'user_id', id), true);
      assert.equal(await exists('"user"', 'id', id), true);
    }

    id = await fixture({ credential: true });
    assert.equal((await service.accountSummary(db, headers)).hasPassword, true);
    await denied(() => service.withdrawConsent(db, headers, ''), 'INVALID_PASSWORD');
    await denied(() => service.deleteAccount(db, headers, 'wrong-password'), 'INVALID_PASSWORD');
    await service.withdrawConsent(db, headers, password);
    await service.deleteAccount(db, headers, password);
    assert.equal(await exists('"user"', 'id', id), false);

    id = await fixture({ admin: true });
    await denied(() => service.deleteAccount(db, headers, ''), 'ADMIN_ACCOUNT_PROTECTED');
    assert.equal(await exists('"user"', 'id', id), true);
    console.log('Account confirmation passed: recent Google sessions, stored freshness/verification, provider restrictions, credential passwords, admin protection, and deletion cascades.');
  } finally {
    delete globalThis.__accountConfirmationFixture;
    await client.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
