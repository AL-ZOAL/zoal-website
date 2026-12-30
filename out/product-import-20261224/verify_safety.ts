import dotenv from 'dotenv';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.supabase_service_role || '').trim();
const sb = createClient(url, key, { auth: { persistSession: false } });
async function main() {
  const { data, error } = await sb.from('zoal_supabase_products').select('friendly_id,name,category,price,is_active,data').like('friendly_id', 'zoal-draft-20261224-%');
  if (error) { console.error(error); return; }
  let bad = 0;
  for (const r of (data||[])) {
    const d = r.data || {};
    const statusOk = String(d.status).toLowerCase() === 'draft';
    const activeOk = r.is_active === false && d.isActive === false && d.is_active === false && d.published === false;
    const priceOk = r.price === null;
    if (!statusOk || !activeOk || !priceOk) { bad++; console.log('UNSAFE:', r.friendly_id, r.name, 'status=',d.status,'is_active=',r.is_active,'isActive=',d.isActive,'published=',d.published,'price=',r.price); }
  }
  console.log('total:', data.length, 'unsafe:', bad);
  // also verify existing 5 products unchanged count
  const { data: all } = await sb.from('zoal_supabase_products').select('friendly_id').not('friendly_id', 'like', 'zoal-draft-20261224-%');
  console.log('non-draft rows:', (all||[]).length);
}
main();
