import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import Papa from 'papaparse';
import { createClient } from '@supabase/supabase-js';
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.supabase_service_role || '').trim();
const sb = createClient(url, key, { auth: { persistSession: false } });
async function main() {
  const { data } = await sb.from('zoal_supabase_products').select('friendly_id,data').like('friendly_id', 'zoal-draft-20261224-%');
  const csvRaw = fs.readFileSync(path.join(process.cwd(),'out/product-import-20261224/candidate_groups.csv'),'utf8');
  const rows: any[] = (Papa.parse(csvRaw,{header:true,skipEmptyLines:true}).data as any[]);
  const byTitle = new Map(rows.map(r=>[r.proposed_title.trim(), r]));
  let mism=0;
  for (const r of (data||[])) {
    const g = byTitle.get(r.data?.name);
    if (!g) continue;
    const expected = parseInt(g.image_count);
    const actual = (r.data?.images||[]).length;
    if (expected !== actual) { mism++; console.log('MISMATCH:', r.friendly_id, r.data?.name, 'expected', expected, 'actual', actual); }
  }
  console.log('mismatches:', mism);
}
main();
