import dotenv from 'dotenv';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.supabase_service_role || '').trim();
const sb = createClient(url, key, { auth: { persistSession: false } });
async function main() {
  const { data } = await sb.from('zoal_products').select('id,name,slug').ilike('slug', '%esapharma%');
  console.log('esapharma:', data);
  const { data: d2 } = await sb.from('zoal_products').select('id,name,slug').ilike('slug', '%movate%');
  console.log('movate:', d2);
  // also check empty/null slugs
  const { data: d3 } = await sb.from('zoal_products').select('id,name,slug').or('slug.is.null,slug.eq.');
  console.log('null/empty slugs:', d3?.length);
}
main();
