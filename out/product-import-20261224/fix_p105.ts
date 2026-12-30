import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const root = path.resolve(process.cwd(), 'out/product-import-20261224');
const optimizedDir = path.join(root, 'optimized');
const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.supabase_service_role || '').trim();
const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const STORAGE_PREFIX = 'products/drafts/zoal-batch-20261224';
const slug = 'patterned-scarves-set-d-multi-product-photos-includes-duplicate-copy-filenames';
// Actually use the slug already in DB for P105
const friendlyId = 'zoal-draft-20261224-105';

async function main() {
  // get existing row to find current slug/storage_prefix
  const { data: row, error: rerr } = await sb.from('zoal_supabase_products').select('data').eq('friendly_id', friendlyId).single();
  if (rerr) throw rerr;
  const existingSlug = row.data.seoSlug;
  const existingPrefix = row.data.storage_prefix;
  console.log('existing slug:', existingSlug);

  const imageFiles = ['IMG_20260617_170621.webp','IMG_20260617_170713.webp','IMG_20260617_170722 - Copy (2).webp','IMG_20260617_170722 - Copy - Copy.webp','IMG_20260617_170722 - Copy.webp','IMG_20260617_170722.webp','IMG_20260617_170727 - Copy.webp','IMG_20260617_170727.webp','IMG_20260617_170729 - Copy (2).webp','IMG_20260617_170729 - Copy - Copy.webp','IMG_20260617_170729 - Copy.webp','IMG_20260617_170729.webp'];

  const publicUrls: string[] = [];
  const gallery: any[] = [];
  for (let i = 0; i < imageFiles.length; i++) {
    const fname = imageFiles[i];
    const localPath = path.join(optimizedDir, fname);
    if (!fs.existsSync(localPath)) { console.error('MISSING:', fname); continue; }
    const buf = fs.readFileSync(localPath);
    const storagePath = `${STORAGE_PREFIX}/${existingSlug}/${fname}`;
    const { error } = await sb.storage.from('products').upload(storagePath, buf, { contentType: 'image/webp', upsert: true });
    if (error) throw new Error(`upload ${fname}: ${error.message}`);
    const { data: u } = sb.storage.from('products').getPublicUrl(storagePath);
    publicUrls.push(u.publicUrl);
    gallery.push({ order: i+1, role: i===0?'main':'gallery', source_filename: fname, public_url: u.publicUrl, storage_path: storagePath, upload_status: 'UPLOADED' });
    process.stdout.write('.');
  }
  console.log('\nuploaded', publicUrls.length, '/', imageFiles.length);

  // update DB row data
  const main = publicUrls[0];
  const updatedData = { ...row.data };
  updatedData.images = publicUrls;
  updatedData.image_urls = publicUrls;
  updatedData.image = main;
  updatedData.image_url = main;
  updatedData.imageUrl = main;
  updatedData.thumbnail = main;
  updatedData.seoOpenGraphImage = main;
  updatedData.image_gallery = gallery;
  updatedData.image_metrics = { image_count: publicUrls.length };
  updatedData.updatedAt = new Date().toISOString();
  updatedData.updated_at = new Date().toISOString();

  const now = new Date().toISOString();
  const { error: uerr } = await sb.from('zoal_supabase_products').update({
    data: updatedData, updated_at: now,
  }).eq('friendly_id', friendlyId);
  if (uerr) throw new Error(uerr.message);
  console.log('UPDATED', friendlyId, publicUrls.length, 'imgs');
}

main().catch(e => { console.error('FATAL', e.message); process.exit(1); });
