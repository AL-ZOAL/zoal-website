import dotenv from 'dotenv';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.supabase_service_role || '').trim();
const sb = createClient(url, key, { auth: { persistSession: false } });
async function main() {
  const { data } = await sb.from('zoal_supabase_products').select('friendly_id,data').like('friendly_id', 'zoal-draft-20261224-%');
  let totalImgs = 0;
  let withZero = 0;
  for (const r of (data||[])) {
    const imgs = (r.data?.images || []).length;
    totalImgs += imgs;
    if (imgs === 0) { withZero++; console.log('ZERO IMG:', r.friendly_id); }
  }
  console.log('products:', data.length, 'total images:', totalImgs, 'with zero:', withZero);
  // spot check one URL
  const first = (data as any[])[0];
  const u = first.data.images[0];
  const res = await fetch(u);
  console.log('spot check HTTP:', res.status, res.headers.get('content-type'), first.friendly_id);
}
main();
