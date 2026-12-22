import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { APPROVED_MIGRATION_ENVIRONMENTS } from '../backend/migration_environments.ts';
import {
  DEFAULT_LOCK_NAME,
  HELD_MIGRATION_FILES,
  PRESERVED_HISTORICAL_TRACKER_ENTRIES,
  RUNNER_VERSION,
  acquireAdvisoryLock,
  createMigrationPlan,
  findTopLevelTransactionControl,
  inspectMigrations,
  loadManifest,
  parseCliArgs,
  runCli,
  runMigrationApply,
  sha256Hex,
  validateAllowlist
} from '../backend/migrate.ts';

const repoRoot = new URL('../', import.meta.url).pathname;
const allowedRealFile = '042_historical_order_item_cost.sql';
const defaultApplyEnv = { DATABASE_URL: 'postgres://localhost/zoal_test' };
const REQUIRED_TRACKER_COLUMNS = ['name', 'sha256', 'applied_by', 'runner_version', 'status'];

class FakePgClient {
  constructor(options = {}) {
    this.options = options;
    this.queries = [];
    this.tracker = new Map(Object.entries(options.tracker || {}));
    this.inTransaction = false;
    this.pendingTracker = null;
    this.connected = false;
    this.ended = false;
  }

  async connect() {
    if (this.options.failConnect) {
      throw new Error('connection refused');
    }
    this.connected = true;
  }

  async end() {
    this.ended = true;
  }

  async query(text, params = []) {
    const sql = String(text);
    const trimmed = sql.trim();
    this.queries.push({ text: sql, params });

    if (/set_config\('statement_timeout'/.test(sql)) {
      return { rows: [{ set_config: params[0] }] };
    }
    if (/set_config\('lock_timeout'/.test(sql)) {
      return { rows: [{ set_config: params[0] }] };
    }
    if (/current_database\(\)/.test(sql)) {
      return {
        rows: [{
          database: this.options.database ?? 'zoal_test',
          role: this.options.role ?? 'postgres',
          server_version: '17.12',
          transaction_read_only: 'off'
        }]
      };
    }
    if (/pg_try_advisory_lock/.test(sql)) {
      return { rows: [{ locked: this.options.lockAvailable ?? true }] };
    }
    if (/pg_advisory_unlock/.test(sql)) {
      return { rows: [{ unlocked: true }] };
    }
    if (/to_regclass\('public\._migrations_tracker'\)/.test(sql)) {
      return { rows: [{ exists: this.options.trackerExists ?? true }] };
    }
    if (/information_schema\.columns/.test(sql)) {
      const exists = this.options.trackerExists ?? true;
      const columns = this.options.trackerColumns ?? REQUIRED_TRACKER_COLUMNS;
      return {
        rows: exists ? columns.map((column_name) => ({ column_name })) : []
      };
    }
    if (/^SELECT name FROM public\._migrations_tracker WHERE name = ANY/.test(trimmed)) {
      const names = params[0] || [];
      return { rows: names.filter((name) => this.tracker.has(name)).map((name) => ({ name })) };
    }
    if (trimmed === 'BEGIN') {
      this.inTransaction = true;
      this.pendingTracker = null;
      return { rows: [] };
    }
    if (trimmed === 'COMMIT') {
      if (this.pendingTracker) {
        this.tracker.set(this.pendingTracker.name, this.pendingTracker.sha256);
      }
      this.inTransaction = false;
      this.pendingTracker = null;
      return { rows: [] };
    }
    if (trimmed === 'ROLLBACK') {
      this.inTransaction = false;
      this.pendingTracker = null;
      return { rows: [] };
    }
    if (/^CREATE TABLE IF NOT EXISTS public\._migrations_tracker/.test(trimmed) ||
        /^ALTER TABLE public\._migrations_tracker ADD COLUMN/.test(trimmed)) {
      return { rows: [] };
    }
    if (/^INSERT INTO public\._migrations_tracker/.test(trimmed)) {
      if (this.options.failOnInsert) throw new Error('insert failed');
      this.pendingTracker = {
        name: params[0],
        sha256: params[1],
        appliedBy: params[2],
        runnerVersion: params[3],
        status: params[4]
      };
      return { rows: [] };
    }
    if (/^SELECT name, sha256, status FROM public\._migrations_tracker WHERE name = \$1/.test(trimmed)) {
      if (this.options.failPostcondition) return { rows: [] };
      const name = params[0];
      if (this.pendingTracker && this.pendingTracker.name === name) {
        return {
          rows: [{
            name,
            sha256: this.pendingTracker.sha256,
            status: this.pendingTracker.status
          }]
        };
      }
      if (this.tracker.has(name)) {
        return { rows: [{ name, sha256: this.tracker.get(name), status: 'applied' }] };
      }
      return { rows: [] };
    }

    if (this.options.failOnMigration) throw new Error('migration SQL failed');
    return { rows: [] };
  }

  findIndex(pattern) {
    return this.queries.findIndex((entry) => pattern.test(entry.text));
  }
}

function createFixture(t, files, manifest) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zoal-migrations-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), content);
  }
  const manifestEntries = manifest ?? Object.entries(files).map(([name, content]) => ({
    name,
    sha256: sha256Hex(content)
  }));
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifestEntries, null, 2));
  return { migrationsDir: dir, manifestPath: path.join(dir, 'manifest.json') };
}

function applyOptions(extra = {}) {
  return {
    allow: [allowedRealFile],
    environment: 'test',
    expectedDatabase: 'zoal_test',
    expectedRole: 'postgres',
    ...extra
  };
}

function applyDeps(client, extraEnv = {}) {
  return { client, env: { ...defaultApplyEnv, ...extraEnv } };
}

// ---------------------------------------------------------------------------
// Task 2 / Task 4: plan-first and allowlist enforcement
// ---------------------------------------------------------------------------

test('default CLI mode is plan-only and does not connect or write', async () => {
  assert.equal(parseCliArgs([]).mode, 'plan');
  const output = [];
  const errors = [];
  const client = new FakePgClient();
  const exitCode = await runCli([], {
    client,
    cwd: repoRoot,
    env: {},
    stdout: (line) => output.push(line),
    stderr: (line) => errors.push(line)
  });

  assert.equal(exitCode, 0, errors.join('\n'));
  assert.match(output.join('\n'), /ZOAL migration plan \(no database changes\)/);
  assert.match(output.join('\n'), /No SQL was executed and no tracker rows were changed/);
  assert.equal(client.queries.length, 0);
});

test('--apply requires an explicit allowlist before any database query', async () => {
  const client = new FakePgClient();
  const errors = [];
  const exitCode = await runCli(['--apply'], {
    client,
    cwd: repoRoot,
    env: {
      DATABASE_URL: defaultApplyEnv.DATABASE_URL,
      MIGRATION_ENVIRONMENT: 'test',
      MIGRATION_EXPECTED_DATABASE: 'zoal_test',
      MIGRATION_EXPECTED_ROLE: 'postgres'
    },
    stdout: () => {},
    stderr: (line) => errors.push(line)
  });

  assert.equal(exitCode, 1);
  assert.match(errors.join('\n'), /requires at least one explicit --allow/);
  assert.equal(client.queries.length, 0);
  await assert.rejects(
    runMigrationApply(applyOptions({ allow: [] }), applyDeps(client)),
    /requires at least one explicit --allow/
  );
  assert.equal(client.queries.length, 0);
});

test('explicit allowlist executes only the selected migration', async () => {
  const client = new FakePgClient();
  const output = [];
  const errors = [];
  const exitCode = await runCli(
    [
      '--apply',
      '--allow', allowedRealFile,
      '--environment', 'test',
      '--expected-database', 'zoal_test',
      '--expected-role', 'postgres'
    ],
    {
      client,
      cwd: repoRoot,
      env: { DATABASE_URL: defaultApplyEnv.DATABASE_URL },
      stdout: (line) => output.push(line),
      stderr: (line) => errors.push(line)
    }
  );

  assert.equal(exitCode, 0, errors.join('\n'));
  assert.deepEqual(Array.from(client.tracker.keys()), [allowedRealFile]);
  assert.match(output.join('\n'), new RegExp(`APPLIED ${allowedRealFile}`));
  assert.equal(client.findIndex(/DELETE FROM/i), -1);
  assert.equal(client.findIndex(/001_core_schema\.sql/), -1);
});

test('unknown, path-like, duplicate and held allowlist entries are rejected', async () => {
  const inspection = await inspectMigrations({ cwd: repoRoot });
  assert.equal(inspection.ok, true, inspection.errors.join('\n'));

  const unknown = validateAllowlist(['999_not_a_real_migration.sql'], inspection);
  assert.match(unknown.errors.join('\n'), /Unknown migration filename/);

  const pathLike = validateAllowlist([`migrations/${allowedRealFile}`], inspection);
  assert.match(pathLike.errors.join('\n'), /Exact migration filename required/);

  const duplicate = validateAllowlist([allowedRealFile, allowedRealFile], inspection);
  assert.match(duplicate.errors.join('\n'), /Duplicate migration filename in allowlist/);

  for (const held of HELD_MIGRATION_FILES) {
    const result = validateAllowlist([held], inspection);
    assert.match(result.errors.join('\n'), /Held Phase 1F exception cannot be allowlisted or executed/, held);
  }
  assert.ok(HELD_MIGRATION_FILES.has('072_single_coupon_redemption_rollback_trigger.sql'));
  assert.ok(HELD_MIGRATION_FILES.has('073_restore_business_insights_core_stats.sql'));
});

test('held exceptions cannot be bypassed through CLI, plan or environment allowlist', async () => {
  const held = '072_single_coupon_redemption_rollback_trigger.sql';
  const parse = parseCliArgs(['--allowed', held]);
  assert.match(parse.errors.join('\n'), /Unknown option: --allowed\. Use --allow/);

  for (const args of [['--plan', '--allow', held], ['--apply', '--allow', held]]) {
    const client = new FakePgClient();
    const output = [];
    const errors = [];
    const exitCode = await runCli(args, {
      client,
      cwd: repoRoot,
      env: {
        DATABASE_URL: defaultApplyEnv.DATABASE_URL,
        MIGRATION_ENVIRONMENT: 'test',
        MIGRATION_EXPECTED_DATABASE: 'zoal_test',
        MIGRATION_EXPECTED_ROLE: 'postgres'
      },
      stdout: (line) => output.push(line),
      stderr: (line) => errors.push(line)
    });
    assert.equal(exitCode, 1);
    assert.match(
      [...output, ...errors].join('\n'),
      /Held Phase 1F exception cannot be allowlisted or executed/
    );
    assert.equal(client.queries.length, 0);
  }

  const envClient = new FakePgClient();
  const envErrors = [];
  const envExit = await runCli(['--apply'], {
    client: envClient,
    cwd: repoRoot,
    env: {
      DATABASE_URL: defaultApplyEnv.DATABASE_URL,
      MIGRATION_ALLOWLIST: held,
      MIGRATION_ENVIRONMENT: 'test',
      MIGRATION_EXPECTED_DATABASE: 'zoal_test',
      MIGRATION_EXPECTED_ROLE: 'postgres'
    },
    stdout: () => {},
    stderr: (line) => envErrors.push(line)
  });
  assert.equal(envExit, 1);
  assert.match(envErrors.join('\n'), /Held Phase 1F exception cannot be allowlisted or executed/);
  assert.equal(envClient.queries.length, 0);
});

// ---------------------------------------------------------------------------
// Checksum, drift, duplicate, missing, extra and SQL safety checks
// ---------------------------------------------------------------------------

test('checksum mismatch is rejected before connecting or executing', async (t) => {
  const fixture = createFixture(t, { '001_test_file.sql': 'SELECT 1;' }, [
    { name: '001_test_file.sql', sha256: '0'.repeat(64) }
  ]);
  const inspection = await inspectMigrations(fixture);
  assert.equal(inspection.ok, false);
  assert.equal(inspection.modified.length, 1);
  assert.equal(inspection.modified[0].name, '001_test_file.sql');

  const client = new FakePgClient();
  await assert.rejects(
    runMigrationApply(
      applyOptions({ allow: ['001_test_file.sql'], ...fixture }),
      applyDeps(client)
    ),
    /Modified migration file/
  );
  assert.equal(client.queries.length, 0);
});

test('missing, extra and duplicate manifest filenames are detected', async (t) => {
  const fixture = createFixture(
    t,
    { '001_present.sql': 'SELECT 1;', '002_extra.sql': 'SELECT 2;' },
    [
      { name: '001_present.sql', sha256: sha256Hex('SELECT 1;') },
      { name: '001_present.sql', sha256: sha256Hex('SELECT 1;') },
      { name: '003_missing.sql', sha256: sha256Hex('SELECT 3;') }
    ]
  );
  const inspection = await inspectMigrations(fixture);
  assert.equal(inspection.ok, false);
  assert.deepEqual(inspection.extra, ['002_extra.sql']);
  assert.deepEqual(inspection.missing, ['003_missing.sql']);
  assert.ok(inspection.duplicates.includes('001_present.sql'));

  const plan = await createMigrationPlan({ ...fixture });
  assert.equal(plan.ok, false);
  assert.match(plan.errors.join('\n'), /duplicate migration filename/);
  assert.match(plan.errors.join('\n'), /Missing migration file/);
  assert.match(plan.errors.join('\n'), /Extra migration file/);
});

test('malformed manifest JSON and invalid manifest entries are rejected', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zoal-manifest-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const badJson = path.join(dir, 'bad.json');
  fs.writeFileSync(badJson, '{not json');
  await assert.rejects(loadManifest(badJson), /not valid JSON/);

  const invalid = path.join(dir, 'invalid.json');
  fs.writeFileSync(invalid, JSON.stringify([
    { name: '../escape.sql', sha256: 'a'.repeat(64) },
    { name: '001_ok.sql', sha256: 'not-a-checksum' }
  ]));
  const loaded = await loadManifest(invalid);
  assert.match(loaded.errors.join('\n'), /invalid migration filename/);
  assert.match(loaded.errors.join('\n'), /invalid SHA-256 checksum/);
  assert.equal(loaded.entries.length, 2);
});

test('symbolic link migration entries are rejected, not ignored', async (t) => {
  const fixture = createFixture(t, { '001_real.sql': 'SELECT 1;' });
  fs.symlinkSync('001_real.sql', path.join(fixture.migrationsDir, '002_link.sql'));
  const inspection = await inspectMigrations(fixture);
  assert.equal(inspection.ok, false);
  assert.match(inspection.errors.join('\n'), /symbolic link: 002_link\.sql/);
  assert.ok(!inspection.files.includes('002_link.sql'));
});

test('top-level transaction control is rejected while quoted bodies are allowed', async (t) => {
  assert.deepEqual(findTopLevelTransactionControl('BEGIN;\nSELECT 1;\nCOMMIT;'), ['BEGIN', 'COMMIT']);
  const safeSql = `
    -- COMMIT in a comment
    SELECT 'BEGIN; COMMIT;';
    DO $body$
    BEGIN
      PERFORM 1;
    END $body$;
  `;
  assert.deepEqual(findTopLevelTransactionControl(safeSql), []);

  const fixture = createFixture(t, { '001_bad.sql': 'SELECT 1;\nCOMMIT;' });
  const inspection = await inspectMigrations(fixture);
  assert.equal(inspection.ok, false);
  assert.match(inspection.errors.join('\n'), /top-level transaction control \(COMMIT\)/);
});

test('transaction-control scanner rejects each top-level statement form', () => {
  const cases = [
    ['BEGIN;', 'BEGIN'],
    ['COMMIT;', 'COMMIT'],
    ['ROLLBACK;', 'ROLLBACK'],
    ['ABORT;', 'ABORT'],
    ['START TRANSACTION;', 'START TRANSACTION'],
    ['SAVEPOINT sp1;', 'SAVEPOINT'],
    ['RELEASE SAVEPOINT sp1;', 'RELEASE SAVEPOINT'],
    ['END TRANSACTION;', 'END TRANSACTION']
  ];
  for (const [sql, expected] of cases) {
    assert.deepEqual(findTopLevelTransactionControl(sql), [expected], sql);
  }
});

test('transaction-control scanner ignores comments, quoted values, identifiers, dollar bodies and functions', () => {
  const safeSql = `
    -- BEGIN; COMMIT; ROLLBACK;
    /* outer /* nested COMMIT; */ ABORT; */
    SELECT 'BEGIN; COMMIT; ROLLBACK;', E'it\\'s COMMIT;';
    SELECT "BEGIN" FROM "table_with_COMMIT";
    DO $$
    BEGIN
      PERFORM 'ROLLBACK;';
    END $$;
    DO $body$
    BEGIN
      PERFORM 1;
    END $body$;
    CREATE OR REPLACE FUNCTION public.test_tx_scanner()
    RETURNS void
    LANGUAGE plpgsql
    AS $fn$
    BEGIN
      PERFORM 1;
    END;
    $fn$;
    CREATE FUNCTION public.test_tx_scanner_sql() RETURNS int
    LANGUAGE sql AS 'SELECT 1; -- COMMIT;';
  `;
  assert.deepEqual(findTopLevelTransactionControl(safeSql), []);
});

test('transaction-control scanner still finds control outside safe quoted bodies', () => {
  const sql = `
    -- COMMIT in a comment is ignored
    SELECT 'BEGIN in a string';
    DO $body$
    BEGIN
      PERFORM 1;
    END $body$;
    COMMIT;
  `;
  assert.deepEqual(findTopLevelTransactionControl(sql), ['COMMIT']);
});

// ---------------------------------------------------------------------------
// Preconditions, environment identity and advisory lock
// ---------------------------------------------------------------------------

test('failed preconditions stop before transaction or migration SQL', async (t) => {
  const fixture = createFixture(
    t,
    { '001_test_file.sql': 'SELECT 1;', '002_unlisted.sql': 'SELECT 2;' },
    [{ name: '001_test_file.sql', sha256: sha256Hex('SELECT 1;') }]
  );
  const client = new FakePgClient();
  await assert.rejects(
    runMigrationApply(applyOptions({ allow: ['001_test_file.sql'], ...fixture }), applyDeps(client)),
    /Extra migration file/
  );
  assert.equal(client.queries.length, 0);
});

test('environment registry contains only reviewed local and test identities with exact hosts', () => {
  assert.deepEqual(Object.keys(APPROVED_MIGRATION_ENVIRONMENTS).sort(), ['local', 'test']);
  assert.equal(APPROVED_MIGRATION_ENVIRONMENTS.local.database, 'zoal_local');
  assert.equal(APPROVED_MIGRATION_ENVIRONMENTS.local.role, 'postgres');
  assert.deepEqual([...APPROVED_MIGRATION_ENVIRONMENTS.local.hosts], ['localhost', '127.0.0.1', '::1']);
  assert.equal(APPROVED_MIGRATION_ENVIRONMENTS.test.database, 'zoal_test');
  assert.equal(APPROVED_MIGRATION_ENVIRONMENTS.test.role, 'postgres');
  assert.deepEqual([...APPROVED_MIGRATION_ENVIRONMENTS.test.hosts], ['localhost', '127.0.0.1', '::1']);
  assert.equal(Object.hasOwn(APPROVED_MIGRATION_ENVIRONMENTS, 'staging'), false);
  assert.equal(Object.hasOwn(APPROVED_MIGRATION_ENVIRONMENTS, 'production'), false);
});

test('environment must be in the reviewed registry; free-form values cannot authorize a database', async () => {
  const unknownClient = new FakePgClient();
  await assert.rejects(
    runMigrationApply(applyOptions({ environment: 'staging' }), applyDeps(unknownClient, {
      DATABASE_URL: 'postgres://db.example.com/zoal_staging'
    })),
    /not in the reviewed migration environment registry/
  );
  assert.equal(unknownClient.queries.length, 0);

  const freeFormClient = new FakePgClient({ database: 'zoal_production' });
  await assert.rejects(
    runMigrationApply(
      applyOptions({ expectedDatabase: 'zoal_production' }),
      applyDeps(freeFormClient)
    ),
    /Expected database for environment "test" must be "zoal_test"/
  );
  assert.equal(freeFormClient.queries.length, 0);
});

test('expected role is required, must match the registry and must match the connected role', async () => {
  const missingRoleClient = new FakePgClient();
  const noRole = applyOptions();
  delete noRole.expectedRole;
  await assert.rejects(
    runMigrationApply(noRole, applyDeps(missingRoleClient)),
    /requires an explicit expected role/
  );
  assert.equal(missingRoleClient.queries.length, 0);

  const wrongRegistryRole = new FakePgClient();
  await assert.rejects(
    runMigrationApply(applyOptions({ expectedRole: 'zoal_migrator' }), applyDeps(wrongRegistryRole)),
    /Expected role for environment "test" must be "postgres"/
  );
  assert.equal(wrongRegistryRole.queries.length, 0);

  const wrongConnectedRole = new FakePgClient({ role: 'zoal_migrator' });
  await assert.rejects(
    runMigrationApply(applyOptions(), applyDeps(wrongConnectedRole)),
    /Environment role mismatch/
  );
  assert.equal(wrongConnectedRole.findIndex(/pg_try_advisory_lock/), -1);
});

test('connection host must be approved for the environment', async () => {
  const client = new FakePgClient();
  await assert.rejects(
    runMigrationApply(applyOptions(), applyDeps(client, {
      DATABASE_URL: 'postgres://db.example.com/zoal_test'
    })),
    /Connection host is not approved for environment "test"/
  );
  assert.equal(client.queries.length, 0);

  const invalid = new FakePgClient();
  await assert.rejects(
    runMigrationApply(applyOptions(), applyDeps(invalid, { DATABASE_URL: 'not a url' })),
    /not a valid PostgreSQL connection URL/
  );
  assert.equal(invalid.queries.length, 0);
});

test('environment identity mismatch stops before lock and migration execution', async () => {
  const client = new FakePgClient({ database: 'zoal_production' });
  await assert.rejects(
    runMigrationApply(applyOptions(), applyDeps(client)),
    /Environment mismatch/
  );
  assert.equal(client.findIndex(/pg_try_advisory_lock/), -1);
  assert.equal(client.findIndex(/^CREATE TABLE IF NOT EXISTS public\._migrations_tracker/), -1);
  assert.equal(client.tracker.size, 0);
});

test('advisory-lock failure stops before tracker changes or migration execution', async () => {
  const client = new FakePgClient({ lockAvailable: false });
  await assert.rejects(
    runMigrationApply(applyOptions(), applyDeps(client)),
    /Could not acquire advisory lock/
  );
  assert.equal(client.findIndex(/^INSERT INTO public\._migrations_tracker/), -1);
  assert.equal(client.findIndex(/^CREATE TABLE IF NOT EXISTS public\._migrations_tracker/), -1);
  assert.equal(client.findIndex(/pg_advisory_unlock/), -1);
  assert.equal(client.tracker.size, 0);
});

test('configured statement and lock timeouts are applied before identity checks', async () => {
  const client = new FakePgClient();
  const result = await runMigrationApply(
    applyOptions({ statementTimeoutMs: 12345, lockTimeoutMs: 6789 }),
    applyDeps(client)
  );
  assert.equal(result.ok, true);
  assert.deepEqual(client.queries[0], {
    text: "SELECT set_config('statement_timeout', $1, false)",
    params: ['12345']
  });
  assert.deepEqual(client.queries[1], {
    text: "SELECT set_config('lock_timeout', $1, false)",
    params: ['6789']
  });
});

// ---------------------------------------------------------------------------
// Transactions, tracker atomicity, postconditions and no automatic baseline
// ---------------------------------------------------------------------------

test('migration failure rolls back the migration transaction and tracker row', async () => {
  const client = new FakePgClient({ failOnMigration: true });
  await assert.rejects(
    runMigrationApply(applyOptions(), applyDeps(client)),
    /failed and was rolled back/
  );

  const lastBegin = client.queries.map((entry) => entry.text.trim()).lastIndexOf('BEGIN');
  assert.notEqual(lastBegin, -1);
  assert.equal(client.queries[lastBegin + 2].text.trim(), 'ROLLBACK');
  assert.equal(client.tracker.size, 0);
  assert.ok(client.findIndex(/pg_advisory_unlock/) > lastBegin);
  assert.equal(client.findIndex(/^INSERT INTO public\._migrations_tracker/), -1);
});

test('checksum and applied status are written and postcondition-checked before commit', async () => {
  const client = new FakePgClient();
  const checksum = sha256Hex(fs.readFileSync(path.join(repoRoot, 'migrations', allowedRealFile)));
  const result = await runMigrationApply(applyOptions(), applyDeps(client));

  assert.deepEqual(result.applied, [{ name: allowedRealFile, sha256: checksum }]);

  const beginIndex = client.queries.map((entry) => entry.text.trim()).lastIndexOf('BEGIN');
  const migrationIndex = client.findIndex(new RegExp(allowedRealFile.replace('.', '\\.')));
  const insertIndex = client.findIndex(/^INSERT INTO public\._migrations_tracker/);
  const postconditionIndex = client.findIndex(/^SELECT name, sha256, status FROM public\._migrations_tracker WHERE name = \$1/);
  const commitIndex = client.queries.map((entry) => entry.text.trim()).lastIndexOf('COMMIT');

  assert.ok(beginIndex < migrationIndex);
  assert.ok(migrationIndex < insertIndex);
  assert.ok(insertIndex < postconditionIndex);
  assert.ok(postconditionIndex < commitIndex);
  assert.equal(client.tracker.get(allowedRealFile), checksum);
  assert.deepEqual(client.queries[insertIndex].params, [
    allowedRealFile,
    checksum,
    'postgres',
    RUNNER_VERSION,
    'applied'
  ]);
  assert.equal(client.inTransaction, false);
});

test('wrong tracker schema is rejected without any tracker DDL or writes', async () => {
  const client = new FakePgClient({
    trackerColumns: ['id', 'name', 'executed_at']
  });
  await assert.rejects(
    runMigrationApply(applyOptions(), applyDeps(client)),
    /Migration tracker is missing required columns: sha256, applied_by, runner_version, status/
  );
  assert.equal(client.findIndex(/CREATE\s+TABLE/i), -1);
  assert.equal(client.findIndex(/ALTER\s+TABLE/i), -1);
  assert.equal(client.findIndex(/DROP\s+TABLE/i), -1);
  assert.equal(client.findIndex(/^BEGIN$/), -1);
  assert.equal(client.findIndex(/^INSERT INTO public\._migrations_tracker/), -1);
  assert.equal(client.findIndex(/^UPDATE\s+public\._migrations_tracker/i), -1);
  assert.equal(client.findIndex(/^DELETE\s+FROM\s+public\._migrations_tracker/i), -1);
  assert.equal(client.findIndex(new RegExp(allowedRealFile.replace('.', '\\.'))), -1);
  assert.equal(client.tracker.size, 0);
  assert.ok(client.queries.every((entry) => /^\s*SELECT\b/i.test(entry.text)));
});

test('missing tracker table fails closed without any tracker DDL or writes', async () => {
  const client = new FakePgClient({ trackerExists: false });
  await assert.rejects(
    runMigrationApply(applyOptions(), applyDeps(client)),
    /Migration tracker table public\._migrations_tracker does not exist/
  );
  assert.equal(client.findIndex(/CREATE\s+TABLE/i), -1);
  assert.equal(client.findIndex(/ALTER\s+TABLE/i), -1);
  assert.equal(client.findIndex(/DROP\s+TABLE/i), -1);
  assert.equal(client.findIndex(/^BEGIN$/), -1);
  assert.equal(client.findIndex(/^INSERT INTO public\._migrations_tracker/), -1);
  assert.equal(client.findIndex(/^UPDATE\s+public\._migrations_tracker/i), -1);
  assert.equal(client.findIndex(/^DELETE\s+FROM\s+public\._migrations_tracker/i), -1);
  assert.equal(client.findIndex(new RegExp(allowedRealFile.replace('.', '\\.'))), -1);
  assert.equal(client.tracker.size, 0);
  assert.ok(client.queries.every((entry) => /^\s*SELECT\b/i.test(entry.text)));
});

test('postcondition failure rolls back and does not commit tracker state', async () => {
  const client = new FakePgClient({ failPostcondition: true });
  await assert.rejects(
    runMigrationApply(applyOptions(), applyDeps(client)),
    /Tracker postcondition failed/
  );
  assert.equal(client.tracker.size, 0);
  const trimmed = client.queries.map((entry) => entry.text.trim());
  assert.equal(trimmed.lastIndexOf('ROLLBACK') > trimmed.lastIndexOf('COMMIT'), true);
});

test('an existing tracker row is never re-run, baselined or deleted', async (t) => {
  const fixture = createFixture(t, { '001_test_file.sql': 'SELECT 1;' });
  const client = new FakePgClient({ tracker: { '001_test_file.sql': sha256Hex('SELECT 1;') } });
  await assert.rejects(
    runMigrationApply(applyOptions({ allow: ['001_test_file.sql'], ...fixture }), applyDeps(client)),
    /Refusing to re-run or silently baseline/
  );
  assert.equal(client.tracker.size, 1);
  assert.equal(client.findIndex(/^INSERT INTO public\._migrations_tracker/), -1);
  assert.equal(client.findIndex(/DELETE FROM/i), -1);
});

test('plan and apply never auto-baseline other untracked files or historical 030 rows', async () => {
  assert.deepEqual(PRESERVED_HISTORICAL_TRACKER_ENTRIES, [
    '030_homepage_sections_expansion.sql',
    '030_homepage_sections_cms.sql'
  ]);
  const planClient = new FakePgClient();
  const plan = await createMigrationPlan({ allow: [allowedRealFile], cwd: repoRoot });
  assert.equal(plan.ok, true);
  assert.equal(planClient.queries.length, 0);

  const applyClient = new FakePgClient();
  await runMigrationApply(applyOptions(), applyDeps(applyClient));
  const inserts = applyClient.queries.filter((entry) => /^INSERT INTO public\._migrations_tracker/.test(entry.text.trim()));
  assert.equal(inserts.length, 1);
  assert.equal(inserts[0].params[0], allowedRealFile);
  for (const preserved of PRESERVED_HISTORICAL_TRACKER_ENTRIES) {
    assert.equal(applyClient.findIndex(new RegExp(preserved.replace('.', '\\.'))), -1);
  }
  assert.equal(applyClient.findIndex(/DELETE FROM/i), -1);
});

// ---------------------------------------------------------------------------
// Connection cleanup and failed connection handling
// ---------------------------------------------------------------------------

test('failed connection is closed and no query runs', async () => {
  const client = new FakePgClient({ failConnect: true });
  await assert.rejects(
    runMigrationApply(applyOptions(), {
      env: defaultApplyEnv,
      createClient: () => client
    }),
    /connection refused/
  );
  assert.equal(client.queries.length, 0);
  assert.equal(client.ended, true);
});

test('mid-run failure still unlocks and closes an owned client', async () => {
  const client = new FakePgClient({ failOnMigration: true });
  await assert.rejects(
    runMigrationApply(applyOptions(), {
      env: defaultApplyEnv,
      createClient: () => client
    }),
    /failed and was rolled back/
  );
  assert.equal(client.connected, true);
  assert.ok(client.findIndex(/pg_advisory_unlock/) > -1);
  assert.equal(client.ended, true);
});

// ---------------------------------------------------------------------------
// Retired legacy runner and setup script
// ---------------------------------------------------------------------------

test('server/migrate.ts is retired and cannot execute SQL independently', () => {
  const source = fs.readFileSync(path.join(repoRoot, 'server', 'migrate.ts'), 'utf8');
  assert.match(source, /RETIRED/);
  assert.match(source, /does not execute migrations/);
  assert.doesNotMatch(source, /from ['"]pg['"]/);
  assert.doesNotMatch(source, /new Client/);
  assert.doesNotMatch(source, /\.query\(/);
  assert.doesNotMatch(source, /readFile|fsPromises|readdir/);
  assert.doesNotMatch(source, /\bBEGIN\b|\bCOMMIT\b/);
});

test('server/setup_db.ts is retired and cannot execute the destructive schema', () => {
  const source = fs.readFileSync(path.join(repoRoot, 'server', 'setup_db.ts'), 'utf8');
  assert.match(source, /RETIRED/);
  assert.doesNotMatch(source, /from ['"]pg['"]/);
  assert.doesNotMatch(source, /SUPABASE_SQL_SCHEMA/);
  assert.doesNotMatch(source, /new Client/);
  assert.doesNotMatch(source, /\.query\(/);
  assert.doesNotMatch(source, /DROP TABLE/i);
});

test('legacy 052 verification script delegates migration execution to the runner', () => {
  const source = fs.readFileSync(path.join(repoRoot, 'tests', 'verify_052_permissions.ts'), 'utf8');
  assert.match(source, /runMigrationApply/);
  assert.match(source, /allow: \[MIGRATION_052\]/);
  assert.match(source, /environment: process\.env\.MIGRATION_ENVIRONMENT/);
  assert.match(source, /expectedDatabase: process\.env\.MIGRATION_EXPECTED_DATABASE/);
  assert.match(source, /expectedRole: process\.env\.MIGRATION_EXPECTED_ROLE/);
  assert.match(source, /pgSslOptions/);
  assert.doesNotMatch(source, /readFileSync|readFile\(/);
  assert.doesNotMatch(source, /migrations\//);
  assert.doesNotMatch(source, /CREATE TABLE IF NOT EXISTS _migrations_tracker/);
  assert.doesNotMatch(source, /INSERT INTO _migrations_tracker/);
  assert.doesNotMatch(source, /rejectUnauthorized:\s*false/);
});

test('migration runner contains no tracker or schema DDL', () => {
  const source = fs.readFileSync(path.join(repoRoot, 'backend', 'migrate.ts'), 'utf8');
  assert.doesNotMatch(source, /CREATE\s+TABLE/i);
  assert.doesNotMatch(source, /ALTER\s+TABLE/i);
  assert.doesNotMatch(source, /DROP\s+TABLE/i);
  assert.doesNotMatch(source, /TRUNCATE\s+TABLE/i);
  assert.doesNotMatch(source, /ensureTrackerSchema/);
});

test('application entry points and import endpoint do not execute schema DDL', () => {
  for (const file of ['app.ts', 'app.ts', 'server/product_import.ts']) {
    const source = fs.readFileSync(path.join(repoRoot, file), 'utf8');
    assert.doesNotMatch(source, /CREATE\s+(TABLE|INDEX|TRIGGER|OR\s+REPLACE\s+FUNCTION|FUNCTION|EXTENSION|SCHEMA)/i, file);
    assert.doesNotMatch(source, /ALTER\s+TABLE/i, file);
    assert.doesNotMatch(source, /DROP\s+(TABLE|TRIGGER|FUNCTION|INDEX)/i, file);
    assert.doesNotMatch(source, /TRUNCATE\s+TABLE/i, file);
    assert.doesNotMatch(source, /ENABLE\s+ROW\s+LEVEL\s+SECURITY/i, file);
  }
});

test('package scripts do not expose alternate migration or destructive setup entry points', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
  const scripts = JSON.stringify(pkg.scripts || {});
  assert.doesNotMatch(scripts, /setup_db/);
  assert.doesNotMatch(scripts, /verify_052/);
  assert.doesNotMatch(scripts, /supabase\/migrations/);
});

test('CLI help documents plan default and explicit apply options', async () => {
  const output = [];
  const exitCode = await runCli(['--help'], {
    stdout: (line) => output.push(line),
    stderr: () => {},
    env: {},
    cwd: repoRoot
  });
  assert.equal(exitCode, 0);
  const help = output.join('\n');
  assert.match(help, /plan by default/);
  assert.match(help, /--apply/);
  assert.match(help, /--allow/);
  assert.match(help, /--expected-database/);
  assert.match(help, /--expected-role/);
  assert.match(help, /backend\/migration_environments\.ts/);
  assert.match(help, /DEFAULT_LOCK_NAME|zoal_schema_migrations/);
  assert.equal(typeof DEFAULT_LOCK_NAME, 'string');
});

test('advisory lock helpers fail closed when PostgreSQL refuses the lock', async () => {
  const client = new FakePgClient({ lockAvailable: false });
  await assert.rejects(acquireAdvisoryLock(client, 'test-lock'), /Could not acquire advisory lock/);
});

test('server/supabase.ts quarantines destructive SQL as manual-only legacy', () => {
  const source = fs.readFileSync(path.join(repoRoot, 'server', 'supabase.ts'), 'utf8');
  // Renamed, clearly-marked manual-only constants.
  assert.match(source, /LEGACY_MANUAL_SUPABASE_SQL_SCHEMA/);
  assert.match(source, /LEGACY_MANUAL_SUPABASE_STORAGE_SQL_SCHEMA/);
  assert.match(source, /MANUAL-ONLY LEGACY SQL/);
  // Old executable-looking export names are gone.
  assert.doesNotMatch(source, /export const SUPABASE_SQL_SCHEMA\b/);
  assert.doesNotMatch(source, /export const SUPABASE_STORAGE_SQL_SCHEMA\b/);
  // No runtime execution helpers attached to the SQL strings.
  assert.doesNotMatch(source, /\.query\(/);
  assert.doesNotMatch(source, /new Client/);
});

test('server.ts never serves the quarantined legacy destructive SQL over HTTP', () => {
  const source = fs.readFileSync(path.join(repoRoot, 'app.ts'), 'utf8');
  assert.doesNotMatch(source, /LEGACY_MANUAL_SUPABASE_SQL_SCHEMA/);
  assert.doesNotMatch(source, /DROP\s+TABLE[^;]*CASCADE/);
  // The served sqlSchema is the non-executable notice from backend/supabase.ts, not the
  // destructive legacy schema from server/supabase.ts.
  assert.match(source, /sqlSchema:\s*SUPABASE_SQL_SCHEMA/);
  assert.doesNotMatch(source, /LEGACY_MANUAL_SUPABASE_SQL_SCHEMA|LEGACY_MANUAL_SUPABASE_STORAGE_SQL_SCHEMA/);
});

test('supabase status endpoints require authentication and admin role', () => {
  const appSource = fs.readFileSync(path.join(repoRoot, 'app.ts'), 'utf8');
  const legacySource = fs.readFileSync(path.join(repoRoot, 'app.ts'), 'utf8');
  const routePattern = /app\.get\(['"]\/api\/supabase\/status['"],\s*authenticateRequest,\s*requireRole\(\[['"]admin['"]\]\)/;
  assert.match(appSource, routePattern, 'app.ts status route must require an authenticated admin');
  assert.match(legacySource, routePattern, 'server.ts status route must require an authenticated admin');
});

test('supabase status response never returns destructive SQL and has no execution path', () => {
  const appSource = fs.readFileSync(path.join(repoRoot, 'app.ts'), 'utf8');
  const legacySource = fs.readFileSync(path.join(repoRoot, 'app.ts'), 'utf8');
  const backendSupabaseSource = fs.readFileSync(path.join(repoRoot, 'backend', 'supabase.ts'), 'utf8');
  const legacySupabaseSource = fs.readFileSync(path.join(repoRoot, 'backend', 'supabase.ts'), 'utf8');

  // The production schema constant is a non-executable notice only.
  assert.match(backendSupabaseSource, /export const SUPABASE_SQL_SCHEMA = `-- SCHEMA MOVED TO \/migrations\/001_core_schema\.sql`;/);
  assert.doesNotMatch(backendSupabaseSource, /DROP\s+TABLE/i);
  // The legacy destructive constant is not imported or served by either server.
  assert.doesNotMatch(appSource, /LEGACY_MANUAL_SUPABASE_SQL_SCHEMA|LEGACY_MANUAL_SUPABASE_STORAGE_SQL_SCHEMA/);
  assert.doesNotMatch(legacySource, /LEGACY_MANUAL_SUPABASE_SQL_SCHEMA|LEGACY_MANUAL_SUPABASE_STORAGE_SQL_SCHEMA/);
  // Nothing executes a SQL schema string at runtime.
  assert.doesNotMatch(legacySupabaseSource, /\.query\(|new Client|\.exec\(/);
  for (const source of [appSource, legacySource]) {
    const start = source.indexOf("app.get('/api/supabase/status'");
    const end = source.indexOf('// Migration endpoint removed', start);
    assert.ok(start > -1 && end > start);
    const route = source.slice(start, end);
    assert.doesNotMatch(route, /\.query\(|\.exec\(|new Client|eval\(/);
    // The sync endpoint remains a non-executing 501 stub.
    const syncStart = source.indexOf("app.post('/api/supabase/sync'");
    assert.ok(syncStart > -1);
    const syncRoute = source.slice(syncStart, syncStart + 220);
    assert.match(syncRoute, /async/);
    assert.match(syncRoute, /501/);
    assert.doesNotMatch(syncRoute, /\.query\(|\.exec\(|new Client|eval\(/);
  }
});

test('verify_052_permissions.ts is fail-closed for approved test environment identity', () => {
  const source = fs.readFileSync(path.join(repoRoot, 'tests', 'verify_052_permissions.ts'), 'utf8');
  assert.match(source, /process\.env\.MIGRATION_ENVIRONMENT !== 'test'/);
  assert.match(source, /verifyEnvironmentIdentity\(client,/);
  assert.match(source, /expectedDatabase: process\.env\.MIGRATION_EXPECTED_DATABASE/);
  assert.match(source, /expectedRole: process\.env\.MIGRATION_EXPECTED_ROLE/);
  assert.match(source, /connectionString: process\.env\.DATABASE_URL/);
  // The identity guard must run after connect and before the first DML query.
  const guardIndex = source.indexOf('verifyEnvironmentIdentity(client,');
  const dmlIndex = source.indexOf('SELECT create_customer_atomic');
  assert.ok(guardIndex > -1 && dmlIndex > guardIndex);
  assert.ok(source.indexOf('await client.connect()') < guardIndex);
});

test('verify_052_permissions.ts documents read-only verification and test-user cleanup', () => {
  const source = fs.readFileSync(path.join(repoRoot, 'tests', 'verify_052_permissions.ts'), 'utf8');
  // Delegates migration execution to the runner.
  assert.match(source, /runMigrationApply/);
  assert.match(source, /allow: \[MIGRATION_052\]/);
  // Read queries present.
  assert.match(source, /pg_proc/);
  assert.match(source, /information_schema\.routine_privileges/);
  // DML cleanup is scoped to the generated test user id.
  assert.match(source, /DELETE FROM zoal_users WHERE id = \$1/);
  assert.match(source, /test-user-052-/);
  // No isolated-database safeguard: must not be added to npm test automatically.
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
  const testScript = String(pkg.scripts?.test || '');
  assert.doesNotMatch(testScript, /verify_052/);
});
