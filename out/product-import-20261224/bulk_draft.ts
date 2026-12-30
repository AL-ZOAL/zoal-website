import fs from 'fs';
import path from 'path';
import Papa from 'papaparse';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { friendlyToUUID } from '../../src/lib/uuidMapper.ts';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const root = path.resolve(process.cwd(), 'out/product-import-20261224');
const optimizedDir = path.join(root, 'optimized');
const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim();
const SUPABASE_KEY = (process.env.supabase_service_role || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Missing SUPABASE_URL or supabase_service_role');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const STORAGE_BUCKET = 'products';
const STORAGE_PREFIX = 'products/drafts/zoal-batch-20261224';

const SAMPLE_GROUPS = new Set(['P001','P003','P044','P045','P067','P072','P083','P086','P106','P109']);
const EXCLUDE = new Set(['P061']);

function slugify(s: string): string {
  return String(s || '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-+/g, '-');
}

function ensureUniqueSlug(slug: string, used: Set<string>): string {
  let s = slug;
  let i = 2;
  while (used.has(s)) { s = `${slug}-${i}`; i++; }
  used.add(s);
  return s;
}

async function uploadFile(storagePath: string, localPath: string): Promise<{ publicUrl: string; bytes: number }> {
  const buf = fs.readFileSync(localPath);
  const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(storagePath, buf, {
    contentType: 'image/webp',
    upsert: true,
  });
  if (error) throw new Error(`upload ${storagePath}: ${error.message}`);
  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(storagePath);
  return { publicUrl: data.publicUrl, bytes: buf.length };
}

async function main() {
  const csvRaw = fs.readFileSync(path.join(root, 'candidate_groups.csv'), 'utf8');
  const parsed = Papa.parse(csvRaw, { header: true, skipEmptyLines: true });
  const rows: any[] = parsed.data as any[];

  // filter
  const groups = rows.filter(r => {
    const gid = String(r.group_id).trim();
    if (SAMPLE_GROUPS.has(gid)) return false;
    if (EXCLUDE.has(gid)) return false;
    return true;
  });
  console.log('Bulk groups to process:', groups.length);

  const usedSlugs = new Set<string>();
  // seed used slugs with sample slugs
  const sampleSlugs = ['al-nuaim-sandaliyah-nuaim-attar-6ml','paris-collection-cactus-hair-cream','palmers-hair-food-formula-250g','two-tone-quartz-wristwatch','lisbo-black-square-toe-slide-sandals','5g-time-beige-slide-sandals','in-sole-black-double-buckle-slide-sandals','sage-green-long-sleeve-polo-shirt','runwin-beige-slim-fit-shirt-3xl','veetgold-snail-white-skincare-bottle'];
  sampleSlugs.forEach(s => usedSlugs.add(s));

  const results: any[] = [];
  let friendlyNum = 11;

  for (const g of groups) {
    const gid = String(g.group_id).trim();
    const title = String(g.proposed_title).trim();
    const category = String(g.existing_category).trim() || 'fashion';
    const imageFiles = String(g.image_files).trim().split(/\s+/).filter(Boolean);
    const confidence = String(g.confidence).trim();
    const notes = String(g.review_notes).trim();

    const baseSlug = slugify(title) || `product-${gid.toLowerCase()}`;
    const slug = ensureUniqueSlug(baseSlug, usedSlugs);

    console.log(`\n=== ${gid} ${title} (${imageFiles.length} imgs) slug=${slug} ===`);

    // upload images
    const publicUrls: string[] = [];
    const gallery: any[] = [];
    let uploadErrors = 0;
    for (let i = 0; i < imageFiles.length; i++) {
      const fname = imageFiles[i];
      const localPath = path.join(optimizedDir, fname);
      if (!fs.existsSync(localPath)) {
        console.error(`  MISSING optimized file: ${fname}`);
        uploadErrors++;
        continue;
      }
      const storagePath = `${STORAGE_PREFIX}/${slug}/${fname}`;
      try {
        const { publicUrl } = await uploadFile(storagePath, localPath);
        publicUrls.push(publicUrl);
        gallery.push({
          order: i + 1,
          role: i === 0 ? 'main' : 'gallery',
          source_filename: fname,
          public_url: publicUrl,
          storage_path: storagePath,
          upload_status: 'UPLOADED',
        });
        process.stdout.write('.');
      } catch (e: any) {
        console.error(`\n  UPLOAD FAIL ${fname}: ${e.message}`);
        uploadErrors++;
      }
    }
    console.log(`\n  uploaded ${publicUrls.length}/${imageFiles.length}`);

    if (publicUrls.length === 0) {
      console.error('  No images uploaded, skipping insert');
      continue;
    }

    const main = publicUrls[0];
    const friendlyId = `zoal-draft-20261224-${String(friendlyNum).padStart(2, '0')}`;
    friendlyNum++;
    const id = friendlyToUUID(friendlyId);
    const now = new Date().toISOString();

    const data = {
      id,
      friendly_id: friendlyId,
      name: title,
      nameEn: title,
      nameAr: null,
      description: title,
      descriptionAr: null,
      shortDescription: title,
      shortDescriptionAr: null,
      highlights: null,
      category,
      categoryLabel: 'existing live category',
      category_mapping_status: `mapped to existing live category '${category}' (bulk draft).`,
      subcategory: null,
      productType: null,
      brand: null,
      brandVerification: 'NOT VERIFIED from photos; needs review.',
      color: null,
      material: null,
      size: null,
      ingredients: null,
      labelClaims: null,
      sku: null,
      barcode: null,
      price: null,
      salePrice: null,
      costPrice: null,
      currency: 'SAR',
      inventory: null,
      minStock: null,
      maxStock: null,
      warehouseLocation: null,
      status: 'Draft',
      visibility: 'Public',
      tags: [],
      labels: [],
      fashiongenders: null,
      fashionfit: null,
      seoSlug: slug,
      seoMetaTitle: `${title} | ZOAL`,
      seoMetaDesc: `${title}. Draft product pending review; price, stock and attributes not verified.`,
      seoMetaKeywords: title,
      seoFocusKeyword: title,
      seoOgTitle: title,
      seoOgDesc: `${title}. Draft product pending review.`,
      review_status: 'NEEDS_REVIEW',
      review_notes: [
        `Bulk draft from candidate group ${gid}.`,
        `Confidence: ${confidence}.`,
        notes,
        `No price, SKU, stock, ingredients or delivery terms supplied.`,
      ],
      missing_fields: [
        'price','salePrice','sku','barcode','inventory/stock','warehouseLocation',
        'delivery settings','brand verification','size/material/color',
        'public image URLs (uploaded)','seoSchemaProductData (needs price/availability)',
      ],
      group_id: gid,
      image_indices: [],
      image_order: [],
      draft_id: id,
      upload_state: 'IMAGES_UPLOADED_DRAFT',
      images: publicUrls,
      image_urls: publicUrls,
      image: main,
      image_url: main,
      imageUrl: main,
      thumbnail: main,
      seoOpenGraphImage: main,
      image_gallery: gallery,
      image_url_state: 'UPLOADED_PUBLIC_URLS',
      image_metrics: { image_count: publicUrls.length },
      isActive: false,
      is_active: false,
      published: false,
      scheduled: false,
      status_note: 'Draft intent only. Bulk draft from remaining ZIP images.',
      seoSchemaProductData: null,
      seoCanonicalUrl: `https://www.alzoal.sa/store/${slug}`,
      delivery_note: 'Delivery, warehouse, stock and price are not verified.',
      duplicate_check: {
        status: 'NO_MATCH_FOUND_BY_NAME_AND_SKU_IN_LIVE_PUBLIC_CATALOG',
        checked_against: ['Legit Update','bakery','soap','coffe','dark coffe'],
        method: 'Bulk draft; not individually verified.',
        visual_duplicate_check: 'NOT TESTED',
      },
      id: id,
      createdAt: now.slice(0,10),
      updatedAt: now,
      updated_at: now,
      storage_bucket: 'products',
      storage_prefix: `${STORAGE_PREFIX}/${slug}`,
    };

    // insert into DB
    try {
      const { error } = await supabase.from('zoal_supabase_products').upsert({
        id,
        friendly_id: friendlyId,
        name: title,
        category,
        price: null,
        is_active: false,
        data,
        updated_at: now,
      }, { onConflict: 'id' });
      if (error) throw new Error(error.message);
      console.log(`  INSERTED ${friendlyId} (${publicUrls.length} imgs)`);
      results.push({ friendly_id: friendlyId, id, name: title, category, images: publicUrls.length, main_image: main, upload_errors: uploadErrors });
    } catch (e: any) {
      console.error(`  INSERT FAIL ${friendlyId}: ${e.message}`);
      results.push({ friendly_id: friendlyId, id, name: title, category, images: publicUrls.length, main_image: main, upload_errors: uploadErrors, insert_error: e.message });
    }
  }

  // write result file
  const out = {
    inserted_at: new Date().toISOString(),
    batch_id: 'zoal-zip-20261224-bulk',
    count: results.length,
    rows: results,
  };
  fs.writeFileSync(path.join(root, 'bulk_draft_insert_result.json'), JSON.stringify(out, null, 2));
  console.log('\n\nDONE. Total:', results.length);
  console.log('Errors:', results.filter(r => r.insert_error || r.upload_errors > 0).length);
}

main().catch(e => { console.error('FATAL', e); process.exit(1); });
