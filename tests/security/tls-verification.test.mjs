import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const repoRoot = new URL('../../', import.meta.url);

function read(path) {
  return fs.readFileSync(new URL(path, repoRoot), 'utf8');
}

const runtimeFiles = [
  'app.ts',
  'backend/db.ts',
  'backend/migrate.ts',
  'backend/seo.ts',
  'backend/setup_db.ts',
  'server/ai_gateway.ts',
  'server/ai_translations.ts',
  'server/crm.ts',
  'server/legal.ts',
  'server/migrate.ts',
  'server/product_import.ts',
  'backend/seo.ts',
  'backend/setup_db.ts',
  'server/third_party_integrations.ts'
];

test('runtime database connections verify TLS certificates by default', () => {
  for (const file of runtimeFiles) {
    assert.doesNotMatch(
      read(file),
      /rejectUnauthorized:\s*false/,
      `${file} disables TLS certificate verification`
    );
  }
});

test('TLS helper verifies certificates unless explicitly opted out', async () => {
  const { pgSslOptions } = await import('../../backend/pg_tls.ts');
  const previousOptOut = process.env.PG_SSL_REJECT_UNAUTHORIZED;
  const previousNodeEnv = process.env.NODE_ENV;
  const previousCa = process.env.DATABASE_SSL_CA;
  delete process.env.PG_SSL_REJECT_UNAUTHORIZED;
  delete process.env.DATABASE_SSL_CA;
  try {
    assert.equal(pgSslOptions().rejectUnauthorized, true);
    process.env.PG_SSL_REJECT_UNAUTHORIZED = 'false';
    assert.equal(pgSslOptions().rejectUnauthorized, false);

    // The opt-out must not weaken production connections.
    process.env.NODE_ENV = 'production';
    assert.equal(pgSslOptions().rejectUnauthorized, true);
  } finally {
    if (previousOptOut === undefined) delete process.env.PG_SSL_REJECT_UNAUTHORIZED;
    else process.env.PG_SSL_REJECT_UNAUTHORIZED = previousOptOut;
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousCa === undefined) delete process.env.DATABASE_SSL_CA;
    else process.env.DATABASE_SSL_CA = previousCa;
  }
});

test('TLS helper passes a configured certificate authority and keeps verification on', async () => {
  const { pgSslOptions } = await import('../../backend/pg_tls.ts');
  const previousCa = process.env.DATABASE_SSL_CA;
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.DATABASE_SSL_CA = '-----BEGIN CERTIFICATE-----\\nABC\\n-----END CERTIFICATE-----';
  process.env.NODE_ENV = 'production';
  try {
    const options = pgSslOptions();
    assert.equal(options.rejectUnauthorized, true);
    assert.match(options.ca || '', /^-----BEGIN CERTIFICATE-----\nABC\n-----END CERTIFICATE-----$/);
  } finally {
    if (previousCa === undefined) delete process.env.DATABASE_SSL_CA;
    else process.env.DATABASE_SSL_CA = previousCa;
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
});

test('server setup script is retired and has no SQL execution path', () => {
  const source = read('server/setup_db.ts');
  assert.match(source, /RETIRED/);
  assert.doesNotMatch(source, /from ['"]pg['"]/);
  assert.doesNotMatch(source, /\.query\(/);
  assert.doesNotMatch(source, /DROP TABLE/i);
});
