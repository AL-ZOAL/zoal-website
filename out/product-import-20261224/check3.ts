import dotenv from 'dotenv';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.supabase_service_role || '').trim();
const sb = createClient(url, key, { auth: { persistSession: false } });
async function main() {
  const { data } = await sb.from('zoal_supabase_products').select('id,friendly_id,name').ilike('name', '%esapharma%');
  console.log('supabase esapharma:', data);
  const { data: d2 } = await sb.from('zoal_supabase_products').select('id,friendly_id,name').ilike('name', '%movate%');
  console.log('supabase movate:', d2);
}
main();
