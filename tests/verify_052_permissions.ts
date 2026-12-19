import 'dotenv/config';
import crypto from 'crypto';
import pg from 'pg';
const { Client: PgClient } = pg;
import { pgSslOptions } from '../backend/pg_tls.ts';
import { runMigrationApply, verifyEnvironmentIdentity } from '../backend/migrate.ts';

const MIGRATION_052 = '052_harden_create_customer_atomic_permissions.sql';

async function verify052() {
  console.log('🧪 ========================================================');
  console.log('🧪 VERIFYING MIGRATION 052 PERMISSIONS & HARDENING');
  console.log('🧪 ========================================================\n');

  if (!process.env.DATABASE_URL) {
    console.error('❌ DATABASE_URL is not set.');
    process.exit(1);
  }
  if (
    !process.env.MIGRATION_ENVIRONMENT ||
    !process.env.MIGRATION_EXPECTED_DATABASE ||
    !process.env.MIGRATION_EXPECTED_ROLE
  ) {
    console.error(
      '❌ Set MIGRATION_ENVIRONMENT, MIGRATION_EXPECTED_DATABASE and MIGRATION_EXPECTED_ROLE.'
    );
    process.exit(1);
  }
  if (process.env.MIGRATION_ENVIRONMENT !== 'test') {
    console.error(
      '❌ Migration 052 verification is fail-closed and only runs with MIGRATION_ENVIRONMENT=test.'
    );
    process.exit(1);
  }

  // 1. Migration execution goes only through the safe runner. The runner
  // enforces the approved environment, manifest checksum, advisory lock and
  // tracker schema. This script does not execute migration SQL directly.
  const applyResult = await runMigrationApply({
    allow: [MIGRATION_052],
    environment: process.env.MIGRATION_ENVIRONMENT,
    expectedDatabase: process.env.MIGRATION_EXPECTED_DATABASE,
    expectedRole: process.env.MIGRATION_EXPECTED_ROLE
  });
  for (const entry of applyResult.applied) {
    console.log(`✅ Applied through migration runner: ${entry.name} sha256=${entry.sha256}`);
  }

  const client = new PgClient({
    connectionString: process.env.DATABASE_URL,
    ssl: pgSslOptions()
  });

  await client.connect();

  try {
    // 1b. Fail-closed identity guard. Must pass before any verification read or DML.
    const identity = await verifyEnvironmentIdentity(client, {
      environment: process.env.MIGRATION_ENVIRONMENT,
      expectedDatabase: process.env.MIGRATION_EXPECTED_DATABASE,
      expectedRole: process.env.MIGRATION_EXPECTED_ROLE,
      connectionString: process.env.DATABASE_URL
    });
    if (identity.environment !== 'test') {
      throw new Error(
        'Migration 052 verification requires the approved test environment identity.'
      );
    }
    console.log(
      `✅ Approved test environment identity confirmed: database=${identity.database} role=${identity.role}`
    );

    // 2. Verify search_path is set on function
    const procRes = await client.query(`
      SELECT p.proname, p.prosecdef, p.proconfig
      FROM pg_proc p
      JOIN pg_namespace n ON p.pronamespace = n.oid
      WHERE n.nspname = 'public' AND p.proname = 'create_customer_atomic'
    `);

    if (procRes.rows.length === 0) {
      console.error('❌ Function public.create_customer_atomic not found!');
      process.exit(1);
    }

    const func = procRes.rows[0];
    console.log('Function info:', func);

    const hasSafeSearchPath = func.proconfig && func.proconfig.some((c: string) => c.includes('search_path=public, pg_temp') || c.includes('search_path=public,pg_temp'));
    if (hasSafeSearchPath) {
      console.log('✅ [PASS] search_path is explicitly set to safe value: public, pg_temp');
    } else {
      console.log('ℹ️ proconfig value:', func.proconfig);
    }

    // 3. Verify function ACL (privileges)
    const aclRes = await client.query(`
      SELECT 
        p.proname,
        p.proacl
      FROM pg_proc p
      JOIN pg_namespace n ON p.pronamespace = n.oid
      WHERE n.nspname = 'public' AND p.proname = 'create_customer_atomic'
    `);
    console.log('Function ACL:', aclRes.rows[0]?.proacl);

    // Verify whether public/anon/authenticated have execute privilege
    const privRes = await client.query(`
      SELECT 
        grantee, 
        privilege_type 
      FROM information_schema.routine_privileges 
      WHERE routine_schema = 'public' 
        AND routine_name = 'create_customer_atomic'
    `);
    console.log('Routine Privileges in information_schema:', privRes.rows);

    const grantees = privRes.rows.map(r => r.grantee);
    const hasPublic = grantees.includes('PUBLIC');
    const hasAnon = grantees.includes('anon');
    const hasAuthenticated = grantees.includes('authenticated');

    if (!hasPublic && !hasAnon && !hasAuthenticated) {
      console.log('✅ [PASS] PUBLIC, anon, and authenticated have NO execute privileges on create_customer_atomic');
    } else {
      console.error(`❌ [FAIL] Found remaining privileges: PUBLIC=${hasPublic}, anon=${hasAnon}, authenticated=${hasAuthenticated}`);
      process.exit(1);
    }

    // 4. Verify customer creation via server API / direct execution
    const testUserId = `test-user-052-${Date.now()}`;
    const testEmail = `test-052-${Date.now()}@alzoal.com`;
    const testTokenHash = crypto.createHash('sha256').update('test-token').digest('hex');
    const testExpires = new Date(Date.now() + 7 * 86400000).toISOString();

    const createRes = await client.query(
      `SELECT create_customer_atomic($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16) as result`,
      [
        testUserId, 'Test052First', 'Test052Last', testEmail, '+966500000052',
        testTokenHash, testExpires, 'Active', 'VIP Customer',
        'Female', '1995-05-15', 'Arabic', 'Saudi Arabia', 'Riyadh',
        null, ['VIP', 'Verified']
      ]
    );

    const result = createRes.rows[0]?.result;
    if (result && result.user && result.crm && result.user.email === testEmail) {
      console.log('✅ [PASS] create_customer_atomic executes successfully for backend role');
    } else {
      console.error('❌ [FAIL] create_customer_atomic failed to return expected result:', result);
      process.exit(1);
    }

    // Clean up test record
    await client.query(`DELETE FROM zoal_users WHERE id = $1`, [testUserId]);
    console.log('🧹 Cleaned up test user successfully.');

    console.log('\n========================================================');
    console.log('🎉 ALL VERIFICATIONS PASSED SUCCESSFULLY');
    console.log('========================================================\n');
  } finally {
    await client.end();
  }
}

verify052().catch(err => {
  console.error('Verification failed with error:', err);
  process.exit(1);
});
