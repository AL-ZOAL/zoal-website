import dotenv from 'dotenv';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.supabase_service_role || '').trim();
const sb = createClient(url, key, { auth: { persistSession: false } });
async function main() {
  const { data, error } = await sb.from('zoal_products').select('id,name,slug').order('slug');
  if (error) { console.error(error); return; }
  console.log('total', data.length);
  const counts = new Map<string, number>();
  for (const r of data) counts.set(r.slug, (counts.get(r.slug)||0)+1);
  const dups = [...counts.entries()].filter(([,c])=>c>1);
  console.log('duplicate slugs:', dups);
}
main();
