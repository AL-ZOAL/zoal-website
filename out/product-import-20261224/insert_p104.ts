import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { friendlyToUUID } from '../../src/lib/uuidMapper.ts';
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const root = path.resolve(process.cwd(), 'out/product-import-20261224');
const optimizedDir = path.join(root, 'optimized');
const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.supabase_service_role || '').trim();
const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const STORAGE_PREFIX = 'products/drafts/zoal-batch-20261224';
const title = 'Patterned scarves set C (multi-product photos)';
const category = 'fashion';
const imageFiles = ['IMG_20260617_170443.webp','IMG_20260617_170454.webp','IMG_20260617_170503.webp','IMG_20260617_170509.webp','IMG_20260617_170511.webp'];
const slug = 'patterned-scarves-set-c-multi-product-photos';

async function main() {
  const publicUrls: string[] = [];
  const gallery: any[] = [];
  for (let i = 0; i < imageFiles.length; i++) {
    const fname = imageFiles[i];
    const localPath = path.join(optimizedDir, fname);
    const buf = fs.readFileSync(localPath);
    const storagePath = `${STORAGE_PREFIX}/${slug}/${fname}`;
    const { error } = await sb.storage.from('products').upload(storagePath, buf, { contentType: 'image/webp', upsert: true });
    if (error) throw new Error(`upload ${fname}: ${error.message}`);
    const { data: u } = sb.storage.from('products').getPublicUrl(storagePath);
    publicUrls.push(u.publicUrl);
    gallery.push({ order: i+1, role: i===0?'main':'gallery', source_filename: fname, public_url: u.publicUrl, storage_path: storagePath, upload_status: 'UPLOADED' });
    console.log('uploaded', fname);
  }
  const main = publicUrls[0];
  const friendlyId = 'zoal-draft-20261224-108';
  const id = friendlyToUUID(friendlyId);
  const now = new Date().toISOString();
  const data = {
    id, friendly_id: friendlyId, name: title, nameEn: title, nameAr: null,
    description: title, descriptionAr: null, shortDescription: title, shortDescriptionAr: null,
    highlights: null, category, categoryLabel: 'existing live category',
    category_mapping_status: `mapped to existing live category '${category}' (bulk draft).`,
    subcategory: null, productType: null, brand: null, brandVerification: 'NOT VERIFIED from photos; needs review.',
    color: null, material: null, size: null, ingredients: null, labelClaims: null,
    sku: null, barcode: null, price: null, salePrice: null, costPrice: null, currency: 'SAR',
    inventory: null, minStock: null, maxStock: null, warehouseLocation: null,
    status: 'Draft', visibility: 'Public', tags: [], labels: [],
    fashiongenders: null, fashionfit: null, seoSlug: slug,
    seoMetaTitle: `${title} | ZOAL`,
    seoMetaDesc: `${title}. Draft product pending review; price, stock and attributes not verified.`,
    seoMetaKeywords: title, seoFocusKeyword: title, seoOgTitle: title,
    seoOgDesc: `${title}. Draft product pending review.`,
    review_status: 'NEEDS_REVIEW',
    review_notes: ['Bulk draft from candidate group P104.', 'Confidence: low.', 'Multiple distinct scarves in group shots; split before import.', 'No price, SKU, stock, ingredients or delivery terms supplied.'],
    missing_fields: ['price','salePrice','sku','barcode','inventory/stock','warehouseLocation','delivery settings','brand verification','size/material/color','public image URLs (uploaded)','seoSchemaProductData (needs price/availability)'],
    group_id: 'P104', image_indices: [], image_order: [], draft_id: id,
    upload_state: 'IMAGES_UPLOADED_DRAFT', images: publicUrls, image_urls: publicUrls,
    image: main, image_url: main, imageUrl: main, thumbnail: main, seoOpenGraphImage: main,
    image_gallery: gallery, image_url_state: 'UPLOADED_PUBLIC_URLS',
    image_metrics: { image_count: publicUrls.length },
    isActive: false, is_active: false, published: false, scheduled: false,
    status_note: 'Draft intent only. Bulk draft from remaining ZIP images.',
    seoSchemaProductData: null, seoCanonicalUrl: `https://www.alzoal.sa/store/${slug}`,
    delivery_note: 'Delivery, warehouse, stock and price are not verified.',
    duplicate_check: { status: 'NO_MATCH_FOUND_BY_NAME_AND_SKU_IN_LIVE_PUBLIC_CATALOG', checked_against: ['Legit Update','bakery','soap','coffe','dark coffe'], method: 'Bulk draft; not individually verified.', visual_duplicate_check: 'NOT TESTED' },
    id, createdAt: now.slice(0,10), updatedAt: now, updated_at: now,
    storage_bucket: 'products', storage_prefix: `${STORAGE_PREFIX}/${slug}`,
  };

  const { error } = await sb.from('zoal_supabase_products').upsert({
    id, friendly_id: friendlyId, name: title, category, price: null, is_active: false, data, updated_at: now,
  }, { onConflict: 'id' });
  if (error) throw new Error(error.message);
  console.log('INSERTED', friendlyId, publicUrls.length, 'imgs');
}

main().catch(e => { console.error('FATAL', e.message); process.exit(1); });
