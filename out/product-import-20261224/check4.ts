import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { createClient } from '@supabase/supabase-js';
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.supabase_service_role || '').trim();
const sb = createClient(url, key, { auth: { persistSession: false } });
async function main() {
  const { data } = await sb.from('zoal_supabase_products').select('friendly_id,name').like('friendly_id', 'zoal-draft-20261224-%');
  console.log('total:', data.length);
  // sample titles
  const sampleTitles = ['Al-Nuaim Sandaliyah Nua\'im Attar Roll-On 6 ml','Paris Collection Cactus Hair Cream','Palmer\'s Hair Food Formula 250 g','Two-Tone Quartz Wristwatch with Gold-Tone Dial','LISBO Black Square-Toe Slide Sandals with Gold-Tone Trim','5G TIME Beige Slide Sandals with Wide Straps','in sole Black Double-Buckle Slide Sandals','Sage Green Long-Sleeve Polo Shirt','Runwin Beige Long-Sleeve Slim-Fit Shirt 3XL','Veetgold Snail White Skincare Bottle 7 Days'];
  const sampleInDb = (data||[]).filter((r:any)=>sampleTitles.includes(r.name));
  console.log('samples in db:', sampleInDb.length);
  // bulk titles count
  const bulkInDb = (data||[]).filter((r:any)=>!sampleTitles.includes(r.name));
  console.log('bulk in db:', bulkInDb.length);
  // friendly ids with gaps
  const nums = (data||[]).map((r:any)=>parseInt(r.friendly_id.split('-').pop()||'0')).sort((a:number,b:number)=>a-b);
  const all = new Set(nums);
  const missing = [];
  for (let i=1; i<=108; i++) if (!all.has(i)) missing.push(i);
  console.log('missing friendly numbers (1-108):', missing);
}
main();
