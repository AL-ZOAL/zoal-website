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
  const { data } = await sb.from('zoal_supabase_products').select('name').like('friendly_id', 'zoal-draft-20261224-%');
  const dbNames = new Set((data||[]).map((r:any)=>r.name));
  const csvRaw = fs.readFileSync(path.join(process.cwd(),'out/product-import-20261224/candidate_groups.csv'),'utf8');
  const rows: any[] = (Papa.parse(csvRaw,{header:true,skipEmptyLines:true}).data as any[]);
  const samples = new Set(['P001','P003','P044','P045','P067','P072','P083','P086','P106','P109']);
  const exclude = new Set(['P061']);
  const bulk = rows.filter(r => !samples.has(r.group_id.trim()) && !exclude.has(r.group_id.trim()));
  const missing = bulk.filter(r => !dbNames.has(r.proposed_title.trim()));
  console.log('missing count:', missing.length);
  for (const m of missing) console.log(m.group_id, m.proposed_title, m.image_files);
}
main();
