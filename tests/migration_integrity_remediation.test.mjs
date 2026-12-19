import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// These tests do not connect to a database. They read the migration files in
// the same filename order as backend/migrate.ts and check the SQL contract.
const migrationsDir = new URL('../migrations/', import.meta.url);
const allMigrations = fs.readdirSync(migrationsDir)
  .filter((name) => name.endsWith('.sql'))
  .sort() // Same order as backend/migrate.ts
  .map((name) => ({ name, sql: fs.readFileSync(path.join(migrationsDir.pathname, name), 'utf8') }));

function migration(name) {
  const item = allMigrations.find((entry) => entry.name === name);
  assert.ok(item, `missing migration: ${name}`);
  return item.sql;
}

function functionBody(sql, name) {
  const start = sql.search(new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}\\(`));
  assert.notEqual(start, -1, `missing function: ${name}`);
  const rest = sql.slice(start);
  const match = rest.match(/\n\$\$;|\n\$function\$;/);
  assert.ok(match, `missing terminator for: ${name}`);
  return rest.slice(0, match.index + match[0].length);
}

function lastFunctionDefinition(name) {
  const matches = allMigrations.filter((entry) =>
    new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}\\(`).test(entry.sql)
  );
  assert.ok(matches.length > 0, `no migration defines ${name}`);
  return matches[matches.length - 1];
}

// ---------------------------------------------------------------------------
// Issue A: one coupon usage_count decrement per redemption delete
// ---------------------------------------------------------------------------

test('coupon redemption triggers: chain has duplicate risk, 072 removes it', () => {
  assert.match(migration('046_coupon_redemption_integrity.sql'), /CREATE TRIGGER trg_rollback_coupon_usage_on_redemption_delete/);
  assert.match(migration('047_coupon_redemption_rollback_integrity.sql'), /CREATE TRIGGER trg_rollback_coupon_redemption_usage/);

  const fix = migration('072_single_coupon_redemption_rollback_trigger.sql');
  assert.match(fix, /FROM pg_trigger tg/);
  assert.match(fix, /JOIN pg_namespace pn ON pn\.oid = p\.pronamespace/);
  assert.match(fix, /pn\.nspname = 'public'/);
  assert.match(fix, /p\.prorettype = 'trigger'::regtype/);
  assert.match(fix, /p\.proname IN \(\s*'rollback_coupon_usage_on_redemption_delete',\s*'rollback_coupon_redemption_usage'\s*\)/);
  assert.match(fix, /COALESCE\(array_agg\(tg\.tgname\), ARRAY\[\]::text\[\]\)/);
  assert.match(fix, /FOREACH v_trigger_name IN ARRAY v_trigger_names/);
  assert.match(fix, /EXECUTE format\(\s*'DROP TRIGGER IF EXISTS %I ON public\.zoal_coupon_redemptions'/);
  // No blind name-based trigger drops that could remove an unrelated trigger.
  assert.doesNotMatch(fix, /DROP TRIGGER IF EXISTS trg_rollback/);
  // Exactly one trigger creation in the corrective migration.
  assert.equal((fix.match(/CREATE TRIGGER /g) || []).length, 1);
  assert.match(fix, /CREATE TRIGGER trg_rollback_coupon_redemption_usage\s+AFTER DELETE ON public\.zoal_coupon_redemptions/);
  // No trigger on INSERT may change usage_count; the redeem function owns insert accounting.
  assert.doesNotMatch(fix, /BEFORE INSERT|AFTER INSERT/);
});

test('coupon rollback: one decrement, non-negative, transaction-safe, idempotent', () => {
  const fix = migration('072_single_coupon_redemption_rollback_trigger.sql');
  const fn = functionBody(fix, 'rollback_coupon_redemption_usage');
  assert.equal((fn.match(/UPDATE public\.zoal_coupons/g) || []).length, 1);
  assert.match(fn, /SET usage_count = GREATEST\(0, COALESCE\(usage_count, 0\) - 1\)/);
  assert.match(fn, /WHERE id = OLD\.coupon_id/);
  assert.match(fn, /RETURN OLD;/);
  assert.match(fix, /CREATE TRIGGER trg_rollback_coupon_redemption_usage\s+AFTER DELETE ON public\.zoal_coupon_redemptions\s+FOR EACH ROW/);
  assert.match(fn, /SECURITY DEFINER/);
  assert.match(fn, /SET search_path = public, pg_temp/);
  assert.match(fix, /REVOKE ALL ON FUNCTION public\.rollback_coupon_redemption_usage\(\)/);

  // Insert path stays idempotent: a repeated order_id does nothing.
  const redeem = functionBody(migration('046_coupon_redemption_integrity.sql'), 'redeem_coupon_for_order');
  assert.match(redeem, /IF EXISTS \(SELECT 1 FROM public\.zoal_coupon_redemptions WHERE order_id = p_order_id\) THEN\s+RETURN;/);
  assert.equal((redeem.match(/usage_count = COALESCE\(usage_count, 0\) \+ 1/g) || []).length, 1);
  assert.match(redeem, /INSERT INTO public\.zoal_coupon_redemptions/);
  assert.match(migration('046_coupon_redemption_integrity.sql'), /UNIQUE \(order_id\)/);
});

test('coupon rollback: no later migration re-adds a second rollback trigger', () => {
  const afterFix = allMigrations.filter((entry) => entry.name > '072_single_coupon_redemption_rollback_trigger.sql');
  for (const entry of afterFix) {
    assert.doesNotMatch(entry.sql, /CREATE TRIGGER[^;]*ON public\.zoal_coupon_redemptions/i, entry.name);
  }
  const all = allMigrations.map((entry) => entry.name);
  assert.ok(all.filter((name) => name.startsWith('072_')).length === 1);
});

// ---------------------------------------------------------------------------
// Issue B: financial statistics keep COGS, profit and expenses after full chain
// ---------------------------------------------------------------------------

const REQUIRED_STATS_FIELDS = [
  'totalOrders',
  'totalRevenue',
  'activeCustomers',
  'averageOrderValue',
  'lowStockCount',
  'revenueStatusBasis',
  'refundTotal',
  'netSalesAfterRefunds',
  'totalCogs',
  'grossProfit',
  'grossMargin',
  'operatingExpenses',
  'netProfit',
  'netMargin',
  'cogsStatus',
  'uncostedItemCount',
  'profitStatus'
];

test('complete migration chain ends with the rich business insights function in 073', () => {
  const last = lastFunctionDefinition('zoal_business_insights_core_stats');
  assert.equal(last.name, '073_restore_business_insights_core_stats.sql');
  assert.ok(last.name > '054_business_insights_core_aggregation.sql');
});

test('final business insights function keeps every financial field and formula', () => {
  const fn = functionBody(migration('073_restore_business_insights_core_stats.sql'), 'zoal_business_insights_core_stats');
  for (const field of REQUIRED_STATS_FIELDS) {
    assert.match(fn, new RegExp(`'${field}'`), `missing field: ${field}`);
  }
  // Revenue, refunds, COGS and expense rules are preserved.
  assert.match(fn, /o\.payment_status = 'paid'/);
  assert.match(fn, /o\.status NOT IN \('cancelled', 'refunded'\)/);
  assert.match(fn, /GREATEST\(0, subtotal - discount_amount\)/);
  assert.match(fn, /SUM\(pt\.refund_amount\)/);
  assert.match(fn, /oi\.quantity \* oi\.unit_cost/);
  assert.match(fn, /unit_cost IS NULL/);
  assert.match(fn, /FROM public\.zoal_financial_expenses e/);
  assert.match(fn, /e\.status = 'posted'/);
  // Missing historical cost must not be fabricated.
  assert.match(fn, /'totalCogs', CASE WHEN f\.cogs_complete THEN f\.total_cogs ELSE NULL END/);
  assert.match(fn, /'profitStatus', CASE WHEN f\.cogs_complete THEN 'gross_and_net_profit_available' ELSE 'not_available_without_complete_historical_cogs' END/);
});

test('financial function output matches server/kpi.ts caller keys', () => {
  const kpi = fs.readFileSync(new URL('../server/kpi.ts', import.meta.url), 'utf8');
  const fn = functionBody(migration('073_restore_business_insights_core_stats.sql'), 'zoal_business_insights_core_stats');
  for (const key of ['totalRevenue', 'totalOrders', 'averageOrderValue', 'activeCustomers', 'lowStockCount',
    'grossProfit', 'grossMargin', 'netProfit', 'netMargin', 'totalCogs', 'operatingExpenses',
    'revenueStatusBasis', 'profitStatus', 'cogsStatus', 'uncostedItemCount']) {
    assert.match(kpi, new RegExp(`core\\?\\.${key}\\b`), `kpi.ts does not read ${key}`);
    assert.match(fn, new RegExp(`'${key}'`), `function does not return ${key}`);
  }
});

test('073 preserves regional aggregation and server-only grants', () => {
  const regionalDefinitions = allMigrations.filter((entry) =>
    /CREATE OR REPLACE FUNCTION public\.zoal_business_insights_regional\(/.test(entry.sql)
  );
  assert.equal(regionalDefinitions.length, 1);
  assert.equal(regionalDefinitions[0].name, '054_business_insights_core_aggregation.sql');
  assert.doesNotMatch(migration('073_restore_business_insights_core_stats.sql'), /CREATE OR REPLACE FUNCTION public\.zoal_business_insights_regional\(/);

  const fix = migration('073_restore_business_insights_core_stats.sql');
  assert.match(fix, /SECURITY DEFINER\s+SET search_path = public, pg_temp/);
  assert.match(fix, /REVOKE ALL ON FUNCTION public\.zoal_business_insights_core_stats\(timestamptz, timestamptz\)\s+FROM PUBLIC, anon, authenticated;/);
  assert.match(fix, /GRANT EXECUTE ON FUNCTION public\.zoal_business_insights_core_stats\(timestamptz, timestamptz\)\s+TO service_role;/);
  assert.match(fix, /ADD COLUMN IF NOT EXISTS unit_cost/);
  assert.match(fix, /CREATE TABLE IF NOT EXISTS public\.zoal_financial_expenses/);
});
