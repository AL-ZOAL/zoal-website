import pg from 'pg';
import { pgSslOptions } from '../../backend/pg_tls.ts';
import dotenv from 'dotenv';
dotenv.config();

const { Client } = pg;
const client = new Client({ connectionString: process.env.DATABASE_URL, ssl: pgSslOptions() });

async function main() {
  await client.connect();
  const cols = await client.query(`
    SELECT table_name, column_name, data_type, column_default
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN ('zoal_products','zoal_supabase_products','zoal_product_variants','zoal_inventory','zoal_product_seo','zoal_categories','zoal_brands')
    ORDER BY table_name, ordinal_position
  `);
  console.log('=== COLUMNS ===');
  for (const r of cols.rows) console.log([r.table_name, r.column_name, r.data_type, r.column_default].join(' | '));

  const counts = await client.query(`
    SELECT 'zoal_products' t, count(*)::text n FROM zoal_products
    UNION ALL SELECT 'zoal_supabase_products', count(*)::text FROM zoal_supabase_products
    UNION ALL SELECT 'zoal_product_variants', count(*)::text FROM zoal_product_variants
    UNION ALL SELECT 'zoal_product_seo', count(*)::text FROM zoal_product_seo
    UNION ALL SELECT 'zoal_inventory', count(*)::text FROM zoal_inventory
    UNION ALL SELECT 'zoal_categories', count(*)::text FROM zoal_categories
    UNION ALL SELECT 'zoal_brands', count(*)::text FROM zoal_brands
  `);
  console.log('=== COUNTS ===');
  for (const r of counts.rows) console.log(r.t, r.n);

  const sup = await client.query(`SELECT friendly_id, name, category, price, is_active, data->>'status' AS status, data->>'sku' AS sku, data->>'isActive' AS is_active_json FROM zoal_supabase_products ORDER BY updated_at DESC NULLS LAST LIMIT 100`);
  console.log('=== ZOAL_SUPABASE_PRODUCTS ===');
  for (const r of sup.rows) console.log(JSON.stringify(r));

  const prod = await client.query(`SELECT id, name, name_en, name_ar, slug, sku, price, sale_price, subcategory, product_type, is_active, image_urls, created_at FROM zoal_products ORDER BY created_at DESC NULLS LAST LIMIT 100`);
  console.log('=== ZOAL_PRODUCTS ===');
  for (const r of prod.rows) console.log(JSON.stringify(r));

  const cats = await client.query(`SELECT id, name, name_ar, slug, parent_id, status, visibility FROM zoal_categories ORDER BY sort_order NULLS LAST, name`);
  console.log('=== CATEGORIES ===');
  for (const r of cats.rows) console.log(JSON.stringify(r));

  const brands = await client.query(`SELECT id, name, slug FROM zoal_brands ORDER BY name`).catch((e) => ({ rows: [{ error: e.message }] }));
  console.log('=== BRANDS ===');
  for (const r of brands.rows) console.log(JSON.stringify(r));

  const triggers = await client.query(`
    SELECT event_object_table, trigger_name, action_timing, event_manipulation
    FROM information_schema.triggers
    WHERE event_object_table IN ('zoal_supabase_products','zoal_products')
    ORDER BY event_object_table, trigger_name
  `);
  console.log('=== TRIGGERS ===');
  for (const r of triggers.rows) console.log(JSON.stringify(r));

  await client.end();
}
main().catch((e) => { console.error('AUDIT_ERROR', e.message); process.exit(1); });
