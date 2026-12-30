import dotenv from 'dotenv';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.supabase_service_role || '').trim();
const sb = createClient(url, key, { auth: { persistSession: false } });
async function main() {
  const { data, error } = await sb.from('zoal_supabase_products').select('friendly_id,name').like('friendly_id', 'zoal-draft-20261224-%');
  if (error) { console.error(error); return; }
  console.log('total draft rows:', data.length);
  // distinct names
  const names = new Set(data.map((r:any)=>r.name));
  console.log('distinct names:', names.size);
  // friendly ids range
  const nums = data.map((r:any)=>parseInt(r.friendly_id.split('-').pop()||'0')).sort((a,b)=>a-b);
  console.log('min', nums[0], 'max', nums[nums.length-1]);
  console.log('count', nums.length);
}
main();
