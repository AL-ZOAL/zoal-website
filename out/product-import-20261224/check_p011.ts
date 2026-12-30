import dotenv from 'dotenv';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.supabase_service_role || '').trim();
const sb = createClient(url, key, { auth: { persistSession: false } });
async function main() {
  const { data } = await sb.from('zoal_supabase_products').select('friendly_id,name,data').eq('name', 'Kalea exfoliating soap box').single();
  console.log('name:', data.name);
  console.log('images:', data.data.images);
  // check URL
  const u = data.data.images[0];
  const res = await fetch(u);
  console.log('HTTP:', res.status, res.headers.get('content-type'));
}
main();
