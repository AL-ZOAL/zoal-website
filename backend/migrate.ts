import { Client } from 'pg';
import crypto from 'node:crypto';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { pgSslOptions } from './pg_tls.ts';
import { getApprovedMigrationEnvironment } from './migration_environments.ts';

export const RUNNER_VERSION = 'phase-1g.2';
export const DEFAULT_LOCK_NAME = 'zoal_schema_migrations';
export const DEFAULT_STATEMENT_TIMEOUT_MS = 60000;
export const DEFAULT_LOCK_TIMEOUT_MS = 10000;

const MIGRATION_FILENAME_PATTERN = /^\d{3}_[a-z0-9_]+\.sql$/;
const SHA256_PATTERN = /^[a-f0-9]{64}$/;
const ENVIRONMENT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const TRACKER_REQUIRED_COLUMNS = ['name', 'sha256', 'applied_by', 'runner_version', 'status'] as const;

/**
 * Phase 1F exceptions. These files must not be executed or baselined by the
 * migration runner. A future change must review and remove a file from this
 * list explicitly before it can be allowlisted.
 */
export const HELD_MIGRATION_FILES = new Set([
  '059_harden_branding_settings_security.sql',
  '060_restrict_branding_settings_sensitive_access.sql',
  '060_create_returns_legal_document.sql',
  '062_blog_cms_final_security_and_hardening.sql',
  '066_atomic_order_creation.sql',
  '068_support_live_schema_alignment.sql',
  '069_update_zoal_branding_logo.sql',
  '070_security_alignment.sql',
  '071_rls_helper_execute_grants.sql',
  '072_single_coupon_redemption_rollback_trigger.sql',
  '073_restore_business_insights_core_stats.sql',
  '074_use_zoallogo_branding_asset.sql',
  '075_optimize_zoal_branding_favicon.sql',
  '076_use_transparent_branding_logo.sql'
]);

/**
 * Historical tracker rows with no migration file in this repository. The
 * runner must never delete or rewrite these rows.
 */
export const PRESERVED_HISTORICAL_TRACKER_ENTRIES = [
  '030_homepage_sections_expansion.sql',
  '030_homepage_sections_cms.sql'
];

export class MigrationRunnerError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'MigrationRunnerError';
    this.code = code;
  }
}

export interface ManifestEntry {
  name: string;
  sha256: string;
}

export interface MigrationInspection {
  ok: boolean;
  migrationsDir: string;
  manifestPath: string;
  entries: ManifestEntry[];
  files: string[];
  missing: string[];
  extra: string[];
  modified: Array<{ name: string; expected: string; actual: string }>;
  duplicates: string[];
  held: string[];
  errors: string[];
}

export interface RunnerOptions {
  mode?: 'plan' | 'apply';
  allow?: string[];
  environment?: string;
  expectedDatabase?: string;
  expectedRole?: string;
  statementTimeoutMs?: number;
  lockTimeoutMs?: number;
  lockName?: string;
  migrationsDir?: string;
  manifestPath?: string;
}

interface ParsedArguments extends RunnerOptions {
  help: boolean;
  errors: string[];
}

interface MigrationClient {
  query(text: string, params?: unknown[]): Promise<{ rows: any[] }>;
  connect?: () => Promise<unknown>;
  end?: () => Promise<unknown>;
}

export interface RunnerDependencies {
  client?: MigrationClient;
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
}

export interface MigrationPlanResult {
  ok: boolean;
  mode: 'plan';
  inspection: MigrationInspection;
  selected: ManifestEntry[];
  held: string[];
  errors: string[];
}

export interface MigrationApplyResult {
  ok: true;
  mode: 'apply';
  environment: string;
  database: string;
  role: string;
  applied: Array<{ name: string; sha256: string }>;
}

export const USAGE = `ZOAL migration runner (plan by default)

Safe plan (default, no database connection):
  npm run migrate -- --plan
  npm run migrate

Plan an explicit allowlist without applying:
  npm run migrate -- --plan --allow 042_historical_order_item_cost.sql

Apply an explicit allowlist (requires an approved environment identity and DATABASE_URL):
  MIGRATION_ENVIRONMENT=test MIGRATION_EXPECTED_DATABASE=zoal_test \\
    MIGRATION_EXPECTED_ROLE=postgres \\
    DATABASE_URL=postgres://localhost/zoal_test npm run migrate -- --apply \\
    --allow 042_historical_order_item_cost.sql

Environment names must match the reviewed registry in
backend/migration_environments.ts. Expected database and role are confirmations
and must match the registry and the connected database.

Options:
  --plan                         Print a plan only (default).
  --apply                        Execute only the explicitly allowlisted files.
  --allow <file.sql>             Exact migration filename. Repeatable.
  --environment <name>           Approved environment name
                                 (or MIGRATION_ENVIRONMENT).
  --expected-database <name>     Required database confirmation
                                 (or MIGRATION_EXPECTED_DATABASE).
  --expected-role <role>         Required database role confirmation
                                 (or MIGRATION_EXPECTED_ROLE).
  --statement-timeout-ms <ms>    Per-session timeout (default ${DEFAULT_STATEMENT_TIMEOUT_MS}).
  --lock-timeout-ms <ms>         Per-session lock timeout (default ${DEFAULT_LOCK_TIMEOUT_MS}).
  --lock-name <name>             Advisory-lock name (default ${DEFAULT_LOCK_NAME}).
  --migrations-dir <path>        Migration directory (default ./migrations).
  --manifest <path>              Manifest path (default <migrations-dir>/manifest.json).
  --help                         Show this help.

Held Phase 1F exceptions are always rejected by --allow:
  ${Array.from(HELD_MIGRATION_FILES).join(', ')}
`;

export function sha256Hex(content: string | Buffer): string {
  return crypto.createHash('sha256').update(content).digest('hex');
}

function isValidMigrationFilename(name: string): boolean {
  return MIGRATION_FILENAME_PATTERN.test(name) && path.basename(name) === name;
}

/**
 * Remove SQL comments, quoted literals, quoted identifiers and dollar-quoted
 * bodies so only top-level SQL tokens are inspected.
 */
export function stripSqlCommentsAndLiterals(sql: string): string {
  let out = '';
  let i = 0;
  const n = sql.length;
  const blank = (ch: string) => (ch === '\n' ? '\n' : ' ');

  while (i < n) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (ch === '-' && next === '-') {
      i += 2;
      out += '  ';
      while (i < n && sql[i] !== '\n') {
        out += ' ';
        i += 1;
      }
      continue;
    }

    if (ch === '/' && next === '*') {
      let depth = 1;
      i += 2;
      out += '  ';
      while (i < n && depth > 0) {
        if (sql[i] === '/' && sql[i + 1] === '*') {
          depth += 1;
          out += '  ';
          i += 2;
        } else if (sql[i] === '*' && sql[i + 1] === '/') {
          depth -= 1;
          out += '  ';
          i += 2;
        } else {
          out += blank(sql[i]);
          i += 1;
        }
      }
      continue;
    }

    if (ch === "'") {
      const previous = i > 0 ? sql[i - 1] : '';
      const beforePrevious = i > 1 ? sql[i - 2] : '';
      const escapeBackslash =
        (previous === 'e' || previous === 'E') &&
        !/[A-Za-z0-9_]/.test(beforePrevious);
      out += ' ';
      i += 1;
      while (i < n) {
        if (sql[i] === "'" && sql[i + 1] === "'") {
          out += '  ';
          i += 2;
          continue;
        }
        if (escapeBackslash && sql[i] === '\\' && i + 1 < n) {
          out += '  ';
          i += 2;
          continue;
        }
        if (sql[i] === "'") {
          out += ' ';
          i += 1;
          break;
        }
        out += blank(sql[i]);
        i += 1;
      }
      continue;
    }

    if (ch === '"') {
      out += ' ';
      i += 1;
      while (i < n) {
        if (sql[i] === '"' && sql[i + 1] === '"') {
          out += '  ';
          i += 2;
          continue;
        }
        if (sql[i] === '"') {
          out += ' ';
          i += 1;
          break;
        }
        out += blank(sql[i]);
        i += 1;
      }
      continue;
    }

    if (ch === '$') {
      const match = sql.slice(i).match(/^\$([A-Za-z_][A-Za-z0-9_]*)?\$/);
      if (match) {
        const tag = match[0];
        const end = sql.indexOf(tag, i + tag.length);
        const stop = end === -1 ? n : end + tag.length;
        for (let j = i; j < stop; j += 1) out += blank(sql[j]);
        i = stop;
        continue;
      }
    }

    out += ch;
    i += 1;
  }

  return out;
}

const TRANSACTION_CONTROL_PATTERN =
  /\b(BEGIN|COMMIT|ROLLBACK|ABORT|START\s+TRANSACTION|SAVEPOINT|RELEASE\s+SAVEPOINT|END\s+TRANSACTION)\b/gi;

export function findTopLevelTransactionControl(sql: string): string[] {
  const stripped = stripSqlCommentsAndLiterals(sql);
  const found = new Set<string>();
  TRANSACTION_CONTROL_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TRANSACTION_CONTROL_PATTERN.exec(stripped)) !== null) {
    found.add(match[1].toUpperCase().replace(/\s+/g, ' '));
  }
  return Array.from(found);
}

function defaultMigrationsDir(cwd = process.cwd()): string {
  return path.resolve(cwd, 'migrations');
}

function defaultManifestPath(migrationsDir: string): string {
  return path.join(migrationsDir, 'manifest.json');
}

export async function loadManifest(manifestPath: string): Promise<{
  entries: ManifestEntry[];
  duplicates: string[];
  errors: string[];
}> {
  let raw: string;
  try {
    raw = await fsPromises.readFile(manifestPath, 'utf8');
  } catch (err: any) {
    throw new MigrationRunnerError(
      'MANIFEST_READ_FAILED',
      `Cannot read migration manifest ${manifestPath}: ${err.message || err}`
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err: any) {
    throw new MigrationRunnerError(
      'MANIFEST_INVALID',
      `Migration manifest is not valid JSON: ${err.message || err}`
    );
  }

  const list = Array.isArray(parsed)
    ? parsed
    : (parsed && typeof parsed === 'object' && Array.isArray((parsed as any).migrations)
      ? (parsed as any).migrations
      : null);

  if (!list) {
    throw new MigrationRunnerError(
      'MANIFEST_INVALID',
      'Migration manifest must be an array of { name, sha256 } entries.'
    );
  }

  const entries: ManifestEntry[] = [];
  const seen = new Set<string>();
  const duplicates: string[] = [];
  const errors: string[] = [];

  for (const item of list) {
    if (!item || typeof item !== 'object' || typeof (item as any).name !== 'string') {
      errors.push('Manifest entry is missing a string name.');
      continue;
    }
    const name = (item as any).name as string;
    const sha256 = typeof (item as any).sha256 === 'string'
      ? (item as any).sha256.toLowerCase()
      : '';

    if (!isValidMigrationFilename(name)) {
      errors.push(`Manifest has an invalid migration filename: ${name}`);
    }
    if (!SHA256_PATTERN.test(sha256)) {
      errors.push(`Manifest entry has an invalid SHA-256 checksum: ${name}`);
    }
    if (seen.has(name)) {
      duplicates.push(name);
      errors.push(`Manifest has a duplicate migration filename: ${name}`);
      continue;
    }
    seen.add(name);
    entries.push({ name, sha256 });
  }

  return { entries, duplicates, errors };
}

export async function inspectMigrations(input: {
  migrationsDir?: string;
  manifestPath?: string;
  cwd?: string;
} = {}): Promise<MigrationInspection> {
  const migrationsDir = input.migrationsDir
    ? path.resolve(input.cwd || process.cwd(), input.migrationsDir)
    : defaultMigrationsDir(input.cwd);
  const manifestPath = input.manifestPath
    ? path.resolve(input.cwd || process.cwd(), input.manifestPath)
    : defaultManifestPath(migrationsDir);

  const manifest = await loadManifest(manifestPath);
  const errors = [...manifest.errors];
  const duplicates = [...manifest.duplicates];
  const missing: string[] = [];
  const extra: string[] = [];
  const modified: Array<{ name: string; expected: string; actual: string }> = [];

  let dirEntries: Array<{ name: string; isFile: () => boolean }>;
  try {
    dirEntries = await fsPromises.readdir(migrationsDir, { withFileTypes: true });
  } catch (err: any) {
    throw new MigrationRunnerError(
      'MIGRATIONS_DIR_READ_FAILED',
      `Cannot read migration directory ${migrationsDir}: ${err.message || err}`
    );
  }

  const files: string[] = [];
  for (const entry of dirEntries) {
    if (!entry.name.endsWith('.sql')) continue;
    if ((entry as any).isSymbolicLink?.()) {
      errors.push(`Migration entry is a symbolic link: ${entry.name}`);
      continue;
    }
    if (!entry.isFile()) {
      errors.push(`Migration entry is not a regular file: ${entry.name}`);
      continue;
    }
    files.push(entry.name);
  }
  files.sort();

  const fileSet = new Set(files);
  const manifestNames = new Set(manifest.entries.map((entry) => entry.name));
  const caseSeen = new Map<string, string>();
  for (const file of files) {
    if (!isValidMigrationFilename(file)) {
      errors.push(`Migration directory has an invalid filename: ${file}`);
    }
    const lower = file.toLowerCase();
    const previous = caseSeen.get(lower);
    if (previous && previous !== file) {
      duplicates.push(file);
      errors.push(`Migration directory has duplicate filenames by case: ${previous} and ${file}`);
    }
    caseSeen.set(lower, file);
  }

  for (const entry of manifest.entries) {
    if (!fileSet.has(entry.name)) {
      missing.push(entry.name);
      errors.push(`Missing migration file listed in manifest: ${entry.name}`);
      continue;
    }
    const content = await fsPromises.readFile(path.join(migrationsDir, entry.name));
    const actual = sha256Hex(content);
    if (actual !== entry.sha256) {
      modified.push({ name: entry.name, expected: entry.sha256, actual });
      errors.push(`Modified migration file (checksum mismatch): ${entry.name}`);
    }
    if (!HELD_MIGRATION_FILES.has(entry.name)) {
      const transactionControl = findTopLevelTransactionControl(content.toString('utf8'));
      if (transactionControl.length > 0) {
        errors.push(
          `Migration contains top-level transaction control (${transactionControl.join(', ')}): ${entry.name}`
        );
      }
    }
  }

  for (const file of files) {
    if (!manifestNames.has(file)) {
      extra.push(file);
      errors.push(`Extra migration file is not listed in manifest: ${file}`);
    }
  }

  const held = files.filter((name) => HELD_MIGRATION_FILES.has(name));

  return {
    ok: errors.length === 0,
    migrationsDir,
    manifestPath,
    entries: manifest.entries,
    files,
    missing,
    extra,
    modified,
    duplicates,
    held,
    errors
  };
}

export function validateAllowlist(
  allowlist: string[],
  inspection: MigrationInspection
): { selected: ManifestEntry[]; errors: string[] } {
  const errors: string[] = [];
  const selected: ManifestEntry[] = [];
  const seen = new Set<string>();
  const manifestByName = new Map(inspection.entries.map((entry) => [entry.name, entry]));

  for (const raw of allowlist) {
    if (typeof raw !== 'string' || raw.length === 0) {
      errors.push('Allowlist contains an empty migration filename.');
      continue;
    }
    if (raw !== raw.trim() || !isValidMigrationFilename(raw)) {
      errors.push(`Exact migration filename required in allowlist: ${raw}`);
      continue;
    }
    if (seen.has(raw)) {
      errors.push(`Duplicate migration filename in allowlist: ${raw}`);
      continue;
    }
    seen.add(raw);

    const entry = manifestByName.get(raw);
    if (!entry) {
      errors.push(`Unknown migration filename in allowlist: ${raw}`);
      continue;
    }
    if (!inspection.files.includes(raw)) {
      errors.push(`Allowlisted migration file is missing from disk: ${raw}`);
      continue;
    }
    if (HELD_MIGRATION_FILES.has(raw)) {
      errors.push(`Held Phase 1F exception cannot be allowlisted or executed: ${raw}`);
      continue;
    }
    selected.push(entry);
  }

  selected.sort((a, b) => a.name.localeCompare(b.name));
  return { selected, errors };
}

export async function createMigrationPlan(options: RunnerOptions = {}): Promise<MigrationPlanResult> {
  const inspection = await inspectMigrations({
    migrationsDir: options.migrationsDir,
    manifestPath: options.manifestPath
  });
  const allow = Array.isArray(options.allow) ? options.allow : [];
  const allowResult = validateAllowlist(allow, inspection);
  const errors = [...inspection.errors, ...allowResult.errors];

  return {
    ok: errors.length === 0,
    mode: 'plan',
    inspection,
    selected: allowResult.selected,
    held: inspection.held,
    errors
  };
}

function parsePositiveInteger(
  raw: unknown,
  name: string,
  errors: string[]
): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const text = String(raw);
  if (!/^\d+$/.test(text)) {
    errors.push(`${name} must be a positive integer.`);
    return undefined;
  }
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value <= 0 || value > 2147483647) {
    errors.push(`${name} must be between 1 and 2147483647 milliseconds.`);
    return undefined;
  }
  return value;
}

function splitAllowlistValue(value: string): string[] {
  return value.split(',').map((item) => item.trim()).filter((item) => item.length > 0);
}

export function parseCliArgs(argv: string[]): ParsedArguments {
  const parsed: ParsedArguments = {
    mode: undefined,
    allow: [],
    help: false,
    errors: []
  };
  let sawPlan = false;
  let sawApply = false;

  const readValue = (flag: string, index: number, inline?: string): { value?: string; nextIndex: number } => {
    if (inline !== undefined) return { value: inline, nextIndex: index };
    const next = argv[index + 1];
    if (next === undefined || next.startsWith('--')) {
      parsed.errors.push(`Missing value for ${flag}.`);
      return { nextIndex: index };
    }
    return { value: next, nextIndex: index + 1 };
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const equalsIndex = arg.indexOf('=');
    const flag = arg.startsWith('--') && equalsIndex !== -1 ? arg.slice(0, equalsIndex) : arg;
    const inline = arg.startsWith('--') && equalsIndex !== -1 ? arg.slice(equalsIndex + 1) : undefined;

    switch (flag) {
      case '--plan':
        if (inline !== undefined) {
          parsed.errors.push('--plan does not take a value.');
          break;
        }
        sawPlan = true;
        break;
      case '--apply':
        if (inline !== undefined) {
          parsed.errors.push('--apply does not take a value.');
          break;
        }
        sawApply = true;
        break;
      case '--help':
      case '-h':
        parsed.help = true;
        break;
      case '--allow': {
        const result = readValue(flag, i, inline);
        i = result.nextIndex;
        if (result.value !== undefined) {
          const values = splitAllowlistValue(result.value);
          if (values.length === 0) parsed.errors.push('--allow requires an exact migration filename.');
          parsed.allow = [...(parsed.allow || []), ...values];
        }
        break;
      }
      case '--environment': {
        const result = readValue(flag, i, inline);
        i = result.nextIndex;
        if (result.value !== undefined) parsed.environment = result.value;
        break;
      }
      case '--expected-database': {
        const result = readValue(flag, i, inline);
        i = result.nextIndex;
        if (result.value !== undefined) parsed.expectedDatabase = result.value;
        break;
      }
      case '--expected-role': {
        const result = readValue(flag, i, inline);
        i = result.nextIndex;
        if (result.value !== undefined) parsed.expectedRole = result.value;
        break;
      }
      case '--statement-timeout-ms': {
        const result = readValue(flag, i, inline);
        i = result.nextIndex;
        if (result.value !== undefined) {
          const timeout = parsePositiveInteger(result.value, '--statement-timeout-ms', parsed.errors);
          if (timeout !== undefined) parsed.statementTimeoutMs = timeout;
        }
        break;
      }
      case '--lock-timeout-ms': {
        const result = readValue(flag, i, inline);
        i = result.nextIndex;
        if (result.value !== undefined) {
          const timeout = parsePositiveInteger(result.value, '--lock-timeout-ms', parsed.errors);
          if (timeout !== undefined) parsed.lockTimeoutMs = timeout;
        }
        break;
      }
      case '--lock-name': {
        const result = readValue(flag, i, inline);
        i = result.nextIndex;
        if (result.value !== undefined) parsed.lockName = result.value;
        break;
      }
      case '--migrations-dir': {
        const result = readValue(flag, i, inline);
        i = result.nextIndex;
        if (result.value !== undefined) parsed.migrationsDir = result.value;
        break;
      }
      case '--manifest': {
        const result = readValue(flag, i, inline);
        i = result.nextIndex;
        if (result.value !== undefined) parsed.manifestPath = result.value;
        break;
      }
      case '--allowed':
        parsed.errors.push('Unknown option: --allowed. Use --allow <file.sql>.');
        break;
      default:
        if (arg.startsWith('-')) {
          parsed.errors.push(`Unknown option: ${arg}`);
        } else {
          parsed.errors.push(`Unexpected argument: ${arg}`);
        }
    }
  }

  if (sawPlan && sawApply) {
    parsed.errors.push('--plan and --apply cannot be used together.');
  }
  parsed.mode = sawApply ? 'apply' : 'plan';
  return parsed;
}

function resolveRunnerOptions(
  parsed: ParsedArguments,
  env: NodeJS.ProcessEnv,
  cwd: string
): { options: Required<Pick<RunnerOptions, 'mode' | 'allow' | 'statementTimeoutMs' | 'lockTimeoutMs' | 'lockName'>> & RunnerOptions; errors: string[] } {
  const errors = [...parsed.errors];
  let allow = parsed.allow || [];
  if (allow.length === 0 && typeof env.MIGRATION_ALLOWLIST === 'string' && env.MIGRATION_ALLOWLIST.trim() !== '') {
    allow = splitAllowlistValue(env.MIGRATION_ALLOWLIST);
  }

  const environment = parsed.environment ?? env.MIGRATION_ENVIRONMENT;
  const expectedDatabase = parsed.expectedDatabase ?? env.MIGRATION_EXPECTED_DATABASE;
  const expectedRole = parsed.expectedRole ?? env.MIGRATION_EXPECTED_ROLE;

  const envStatementTimeout = parsePositiveInteger(
    env.MIGRATION_STATEMENT_TIMEOUT_MS,
    'MIGRATION_STATEMENT_TIMEOUT_MS',
    errors
  );
  const envLockTimeout = parsePositiveInteger(
    env.MIGRATION_LOCK_TIMEOUT_MS,
    'MIGRATION_LOCK_TIMEOUT_MS',
    errors
  );

  const lockName = parsed.lockName ?? env.MIGRATION_LOCK_NAME ?? DEFAULT_LOCK_NAME;
  if (typeof lockName !== 'string' || lockName.trim() === '') {
    errors.push('Lock name must not be empty.');
  }

  return {
    options: {
      mode: parsed.mode || 'plan',
      allow,
      environment,
      expectedDatabase,
      expectedRole,
      statementTimeoutMs: parsed.statementTimeoutMs ?? envStatementTimeout ?? DEFAULT_STATEMENT_TIMEOUT_MS,
      lockTimeoutMs: parsed.lockTimeoutMs ?? envLockTimeout ?? DEFAULT_LOCK_TIMEOUT_MS,
      lockName,
      migrationsDir: parsed.migrationsDir
        ? path.resolve(cwd, parsed.migrationsDir)
        : defaultMigrationsDir(cwd),
      manifestPath: parsed.manifestPath
        ? path.resolve(cwd, parsed.manifestPath)
        : undefined
    },
    errors
  };
}

function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/^\[|\]$/g, '');
}

function hostFromConnectionString(connectionString: string): string {
  let parsed: URL;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new MigrationRunnerError(
      'DATABASE_URL_INVALID',
      'DATABASE_URL is not a valid PostgreSQL connection URL.'
    );
  }
  if (!parsed.hostname) {
    throw new MigrationRunnerError(
      'DATABASE_URL_INVALID',
      'DATABASE_URL must include a database host.'
    );
  }
  return normalizeHost(parsed.hostname);
}

export function validateEnvironmentBinding(input: {
  environment?: string;
  expectedDatabase?: string;
  expectedRole?: string;
  connectionString?: string;
}): { environment: string; database: string; role: string; host: string } {
  const environment = input.environment || '';
  if (!environment || !ENVIRONMENT_PATTERN.test(environment)) {
    throw new MigrationRunnerError(
      'ENVIRONMENT_REQUIRED',
      'Apply requires a valid approved environment name (--environment or MIGRATION_ENVIRONMENT).'
    );
  }
  const approved = getApprovedMigrationEnvironment(environment);
  if (!approved) {
    throw new MigrationRunnerError(
      'ENVIRONMENT_NOT_APPROVED',
      `Environment "${environment}" is not in the reviewed migration environment registry.`
    );
  }
  if (!input.expectedDatabase || input.expectedDatabase.trim() === '') {
    throw new MigrationRunnerError(
      'EXPECTED_DATABASE_REQUIRED',
      'Apply requires an explicit expected database name (--expected-database or MIGRATION_EXPECTED_DATABASE).'
    );
  }
  if (input.expectedDatabase !== approved.database) {
    throw new MigrationRunnerError(
      'ENVIRONMENT_CONFIG_MISMATCH',
      `Expected database for environment "${environment}" must be "${approved.database}".`
    );
  }
  if (!input.expectedRole || input.expectedRole.trim() === '') {
    throw new MigrationRunnerError(
      'EXPECTED_ROLE_REQUIRED',
      'Apply requires an explicit expected role (--expected-role or MIGRATION_EXPECTED_ROLE).'
    );
  }
  if (input.expectedRole !== approved.role) {
    throw new MigrationRunnerError(
      'ENVIRONMENT_CONFIG_MISMATCH',
      `Expected role for environment "${environment}" must be "${approved.role}".`
    );
  }
  if (!input.connectionString || input.connectionString.trim() === '') {
    throw new MigrationRunnerError('DATABASE_URL_REQUIRED', 'DATABASE_URL is not set.');
  }
  const host = hostFromConnectionString(input.connectionString);
  const approvedHosts = approved.hosts.map(normalizeHost);
  if (!approvedHosts.includes(host)) {
    throw new MigrationRunnerError(
      'ENVIRONMENT_HOST_MISMATCH',
      `Connection host is not approved for environment "${environment}".`
    );
  }
  return {
    environment,
    database: approved.database,
    role: approved.role,
    host
  };
}

export async function verifyEnvironmentIdentity(
  client: MigrationClient,
  config: {
    environment?: string;
    expectedDatabase?: string;
    expectedRole?: string;
    connectionString?: string;
  }
): Promise<{ environment: string; database: string; role: string; serverVersion: string }> {
  const binding = validateEnvironmentBinding(config);

  const result = await client.query(
    `SELECT current_database() AS database,
            current_user AS role,
            current_setting('server_version') AS server_version,
            current_setting('transaction_read_only') AS transaction_read_only`
  );
  const row = result.rows[0];
  if (!row) {
    throw new MigrationRunnerError('ENVIRONMENT_IDENTITY_FAILED', 'Database identity query returned no row.');
  }
  if (String(row.transaction_read_only || '').toLowerCase() === 'on') {
    throw new MigrationRunnerError('DATABASE_READ_ONLY', 'Database connection is read-only.');
  }
  if (row.database !== binding.database) {
    throw new MigrationRunnerError(
      'ENVIRONMENT_MISMATCH',
      `Environment mismatch for ${binding.environment}: approved database "${binding.database}", connected to "${row.database}".`
    );
  }
  if (row.role !== binding.role) {
    throw new MigrationRunnerError(
      'ENVIRONMENT_MISMATCH',
      `Environment role mismatch for ${binding.environment}: approved role "${binding.role}", connected as "${row.role}".`
    );
  }

  return {
    environment: binding.environment,
    database: String(row.database),
    role: String(row.role),
    serverVersion: String(row.server_version || '')
  };
}

export async function acquireAdvisoryLock(client: MigrationClient, lockName: string): Promise<void> {
  const result = await client.query(
    'SELECT pg_try_advisory_lock(hashtext($1)::bigint) AS locked',
    [lockName]
  );
  const locked = result.rows[0]?.locked;
  if (locked !== true && locked !== 't') {
    throw new MigrationRunnerError(
      'ADVISORY_LOCK_FAILED',
      `Could not acquire advisory lock "${lockName}". Another migration runner may be active.`
    );
  }
}

export async function releaseAdvisoryLock(client: MigrationClient, lockName: string): Promise<void> {
  const result = await client.query(
    'SELECT pg_advisory_unlock(hashtext($1)::bigint) AS unlocked',
    [lockName]
  );
  const unlocked = result.rows[0]?.unlocked;
  if (unlocked !== true && unlocked !== 't') {
    throw new MigrationRunnerError(
      'ADVISORY_UNLOCK_FAILED',
      `Advisory lock "${lockName}" was not released cleanly.`
    );
  }
}

async function verifyTrackerSchema(client: MigrationClient): Promise<void> {
  const existsResult = await client.query(
    "SELECT to_regclass('public._migrations_tracker') IS NOT NULL AS exists"
  );
  const tableExists =
    existsResult.rows[0]?.exists === true || existsResult.rows[0]?.exists === 't';

  if (!tableExists) {
    throw new MigrationRunnerError(
      'TRACKER_MISSING',
      'Migration tracker table public._migrations_tracker does not exist. ' +
        'The runner does not create, alter, or drop tracker tables or columns.'
    );
  }

  const columnsResult = await client.query(
    `SELECT column_name
       FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = '_migrations_tracker'`
  );
  const present = new Set(
    columnsResult.rows.map((row: any) => String(row.column_name))
  );
  const missing = TRACKER_REQUIRED_COLUMNS.filter((column) => !present.has(column));
  if (missing.length > 0) {
    throw new MigrationRunnerError(
      'TRACKER_SCHEMA_MISMATCH',
      `Migration tracker is missing required columns: ${missing.join(', ')}. ` +
        'The runner does not alter tracker tables or columns automatically.'
    );
  }
}

export async function runMigrationApply(
  rawOptions: RunnerOptions,
  deps: {
    client?: MigrationClient;
    env?: NodeJS.ProcessEnv;
    createClient?: (connectionString: string) => MigrationClient;
  } = {}
): Promise<MigrationApplyResult> {
  const options: RunnerOptions = rawOptions || {};
  const allow = Array.isArray(options.allow) ? options.allow : [];
  if (allow.length === 0) {
    throw new MigrationRunnerError(
      'ALLOWLIST_REQUIRED',
      '--apply requires at least one explicit --allow <exact-migration-filename.sql>.'
    );
  }

  const errors: string[] = [];
  const statementTimeoutMs = parsePositiveInteger(
    options.statementTimeoutMs ?? DEFAULT_STATEMENT_TIMEOUT_MS,
    'statement timeout',
    errors
  );
  const lockTimeoutMs = parsePositiveInteger(
    options.lockTimeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS,
    'lock timeout',
    errors
  );
  const lockName = options.lockName || DEFAULT_LOCK_NAME;
  if (errors.length > 0) {
    throw new MigrationRunnerError('INVALID_OPTIONS', errors.join(' '));
  }

  const plan = await createMigrationPlan(options);
  if (!plan.ok) {
    throw new MigrationRunnerError('PRECONDITION_FAILED', plan.errors.join(' '));
  }
  if (plan.selected.length === 0) {
    throw new MigrationRunnerError('ALLOWLIST_REQUIRED', 'No valid migration was selected by the allowlist.');
  }

  const environment = options.environment || '';
  const env = deps.env ?? process.env;
  const connectionString = env.DATABASE_URL || '';
  const binding = validateEnvironmentBinding({
    environment,
    expectedDatabase: options.expectedDatabase,
    expectedRole: options.expectedRole,
    connectionString
  });

  let client = deps.client;
  let ownsClient = false;
  if (!client) {
    client = deps.createClient
      ? deps.createClient(connectionString)
      : (new Client({
          connectionString,
          ssl: pgSslOptions()
        }) as unknown as MigrationClient);
    ownsClient = true;
  }

  let lockAcquired = false;
  let primaryError: unknown;
  try {
    if (ownsClient && typeof client.connect === 'function') {
      await client.connect();
    }
    await client.query("SELECT set_config('statement_timeout', $1, false)", [String(statementTimeoutMs)]);
    await client.query("SELECT set_config('lock_timeout', $1, false)", [String(lockTimeoutMs)]);

    const identity = await verifyEnvironmentIdentity(client, {
      environment: binding.environment,
      expectedDatabase: binding.database,
      expectedRole: binding.role,
      connectionString
    });

    await acquireAdvisoryLock(client, lockName);
    lockAcquired = true;

    await verifyTrackerSchema(client);
    const selectedNames = plan.selected.map((entry) => entry.name);
    const existing = await client.query(
      'SELECT name FROM public._migrations_tracker WHERE name = ANY($1::text[])',
      [selectedNames]
    );
    if (existing.rows.length > 0) {
      const names = existing.rows.map((row: any) => String(row.name)).join(', ');
      throw new MigrationRunnerError(
        'TRACKER_CONFLICT',
        `Refusing to re-run or silently baseline migration already present in tracker: ${names}`
      );
    }

    const applied: Array<{ name: string; sha256: string }> = [];
    for (const entry of plan.selected) {
      const filePath = path.join(plan.inspection.migrationsDir, entry.name);
      const sql = await fsPromises.readFile(filePath, 'utf8');
      const currentChecksum = sha256Hex(sql);
      if (currentChecksum !== entry.sha256) {
        throw new MigrationRunnerError(
          'CHECKSUM_MISMATCH',
          `Migration file changed after plan validation: ${entry.name}`
        );
      }

      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          `INSERT INTO public._migrations_tracker (name, sha256, applied_by, runner_version, status)
           VALUES ($1, $2, $3, $4, $5)`,
          [entry.name, entry.sha256, identity.role, RUNNER_VERSION, 'applied']
        );

        const postcondition = await client.query(
          'SELECT name, sha256, status FROM public._migrations_tracker WHERE name = $1',
          [entry.name]
        );
        if (
          postcondition.rows.length !== 1 ||
          postcondition.rows[0].name !== entry.name ||
          String(postcondition.rows[0].sha256 || '').toLowerCase() !== entry.sha256 ||
          String(postcondition.rows[0].status || '') !== 'applied'
        ) {
          throw new MigrationRunnerError(
            'POSTCONDITION_FAILED',
            `Tracker postcondition failed for ${entry.name}.`
          );
        }

        await client.query('COMMIT');
        applied.push({ name: entry.name, sha256: entry.sha256 });
      } catch (err: any) {
        try {
          await client.query('ROLLBACK');
        } catch (rollbackErr: any) {
          throw new MigrationRunnerError(
            'ROLLBACK_FAILED',
            `Migration ${entry.name} failed and rollback also failed: ${rollbackErr.message || rollbackErr}`
          );
        }
        if (err instanceof MigrationRunnerError) throw err;
        throw new MigrationRunnerError(
          'MIGRATION_FAILED',
          `Migration ${entry.name} failed and was rolled back: ${err.message || err}`
        );
      }
    }

    return {
      ok: true,
      mode: 'apply',
      environment,
      database: identity.database,
      role: identity.role,
      applied
    };
  } catch (err) {
    primaryError = err;
    throw err;
  } finally {
    try {
      if (lockAcquired) {
        await releaseAdvisoryLock(client, lockName);
      }
    } catch (unlockErr: any) {
      if (!primaryError) {
        primaryError = unlockErr;
        throw unlockErr;
      }
      console.error(`⚠️ ${unlockErr.message || unlockErr}`);
    } finally {
      if (ownsClient && typeof client.end === 'function') {
        try {
          await client.end();
        } catch (endErr: any) {
          if (!primaryError) {
            console.error(`⚠️ ${endErr.message || endErr}`);
          }
        }
      }
    }
  }
}

function formatPlan(plan: MigrationPlanResult): string[] {
  const lines: string[] = [];
  lines.push('ZOAL migration plan (no database changes)');
  lines.push(`Manifest: ${plan.inspection.manifestPath}`);
  lines.push(`Migrations directory: ${plan.inspection.migrationsDir}`);
  lines.push(
    `Files: ${plan.inspection.files.length} present; ` +
    `${plan.inspection.missing.length} missing; ` +
    `${plan.inspection.extra.length} extra; ` +
    `${plan.inspection.modified.length} modified; ` +
    `${plan.inspection.duplicates.length} duplicate.`
  );
  lines.push(`Held Phase 1F exceptions (${HELD_MIGRATION_FILES.size}):`);
  for (const name of Array.from(HELD_MIGRATION_FILES).sort()) {
    lines.push(`  HELD ${name}`);
  }
  if (plan.selected.length > 0) {
    lines.push('Explicit allowlist preview:');
    for (const entry of plan.selected) {
      lines.push(`  WOULD APPLY ${entry.name} sha256=${entry.sha256}`);
    }
  } else {
    lines.push('No --allow values supplied. Apply mode needs an explicit allowlist.');
  }
  if (plan.errors.length > 0) {
    lines.push('Precondition errors:');
    for (const error of plan.errors) lines.push(`  ERROR ${error}`);
  }
  lines.push('No SQL was executed and no tracker rows were changed.');
  return lines;
}

export async function runCli(
  argv: string[],
  deps: RunnerDependencies = {}
): Promise<number> {
  const env = deps.env ?? process.env;
  const cwd = deps.cwd ?? process.cwd();
  const stdout = deps.stdout ?? ((text: string) => console.log(text));
  const stderr = deps.stderr ?? ((text: string) => console.error(text));

  const parsed = parseCliArgs(argv);
  if (parsed.help) {
    stdout(USAGE);
    return 0;
  }

  const resolved = resolveRunnerOptions(parsed, env, cwd);
  if (resolved.errors.length > 0) {
    for (const error of resolved.errors) stderr(`Migration runner error: ${error}`);
    return 1;
  }

  try {
    if (resolved.options.mode !== 'apply') {
      const plan = await createMigrationPlan(resolved.options);
      for (const line of formatPlan(plan)) stdout(line);
      return plan.ok ? 0 : 1;
    }

    const result = await runMigrationApply(resolved.options, { client: deps.client, env });
    stdout(`Environment: ${result.environment}`);
    stdout(`Database: ${result.database}`);
    stdout(`Advisory lock acquired and released.`);
    for (const entry of result.applied) {
      stdout(`APPLIED ${entry.name} sha256=${entry.sha256}`);
    }
    stdout(`Applied ${result.applied.length} migration(s) in one transaction each.`);
    return 0;
  } catch (err: any) {
    stderr(`Migration runner error: ${err.message || err}`);
    return 1;
  }
}

const isMainModule = process.argv[1]
  ? pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
  : false;

if (isMainModule) {
  runCli(process.argv.slice(2)).then((exitCode) => {
    process.exitCode = exitCode;
  }).catch((err) => {
    console.error(`Migration runner error: ${err.message || err}`);
    process.exitCode = 1;
  });
}
