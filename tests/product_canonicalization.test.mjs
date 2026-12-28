import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  canonicalizeCatalogProducts,
  getProductDedupManifestMeta
} from '../server/productCanonicalization.ts';

const row = (overrides = {}) => ({
  id: 'row-1',
  name: 'Product',
  category: 'fashion',
  price: 0,
  images: [],
  ...overrides
});

test('generated server manifest matches the dry-run manifest source and includes P011', () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('../out/dedup-manifest.json', import.meta.url), 'utf8'));
  const meta = getProductDedupManifestMeta();
  assert.equal(meta.generatedAt, manifest.generated_at);
  assert.equal(meta.source, 'out/dedup-manifest.json');
  assert.equal(meta.merges, manifest.merges.length);
  assert.equal(meta.enrichedProducts, manifest.products.filter((p) => p.group_id).length);
  assert.equal(manifest.summary.input_products, 108);
  assert.equal(manifest.summary.supplemental_live_rows, 1);
  const p011 = manifest.products.find((p) => p.group_id === 'P011');
  assert.ok(p011, 'P011 must be in the generated manifest');
  assert.equal(p011.canonical_id, 'e4caeb2e-3f34-5266-b7e7-b022746e5896');
  assert.equal(p011.friendly_id, 'zoal-draft-20261224-19');
  assert.equal(p011.name_en, 'Kalea Exfoliating Soap Box');
  assert.equal(p011.name_ar, 'صابون كاليا المقشر في علبة');
  assert.equal(p011.image_count, 1);
  assert.match(p011.images[0], /kalea-exfoliating-soap-box\/IMG_20260614_214758\.webp$/);
});

test('API canonicalization removes the duplicate gold bow sandal row and merges all 16 images', () => {
  const p060 = row({
    id: 'db-p060',
    friendly_id: 'zoal-draft-20261224-66',
    group_id: 'P060',
    name: 'Gold bow square-toe sandals',
    seoSlug: 'gold-bow-square-toe-sandals',
    images: ['https://cdn.example.com/gold/1.webp', 'https://cdn.example.com/gold/2.webp']
  });
  const p062 = row({
    id: 'db-p062',
    friendly_id: 'zoal-draft-20261224-67',
    group_id: 'P062',
    name: 'Gold bow sandals (second set)',
    seoSlug: 'gold-bow-sandals-second-set',
    images: ['https://cdn.example.com/gold/3.webp', 'https://cdn.example.com/gold/4.webp']
  });
  const result = canonicalizeCatalogProducts([p060, p062]);
  assert.equal(result.removedDuplicates, 1);
  assert.equal(result.mergedClusters, 1);
  assert.equal(result.products.length, 1);
  const merged = result.products[0];
  // DB row identity is kept even when the manifest UUID differs because of an
  // earlier draft insert.
  assert.equal(merged.id, 'db-p060');
  assert.equal(merged.friendly_id, 'zoal-draft-20261224-66');
  assert.deepEqual(merged.images, [
    'https://cdn.example.com/gold/1.webp',
    'https://cdn.example.com/gold/2.webp',
    'https://cdn.example.com/gold/3.webp',
    'https://cdn.example.com/gold/4.webp'
  ]);
  assert.equal(merged.image, 'https://cdn.example.com/gold/1.webp');
  assert.deepEqual(merged.merged_product_ids, ['db-p062']);
  assert.deepEqual(merged.merged_from_groups, ['P062']);
  assert.equal(merged.product_group_id, 'P060');
  assert.equal(merged.name, 'Gold Bow Square-Toe Sandals');
  assert.equal(merged.nameAr, 'صنادل مربعة المقدمة ذهبية بقوس');
  assert.equal(merged.title_en, 'Gold Bow Square-Toe Sandals');
  assert.match(merged.description, /not confirmed/);
  assert.match(merged.description_ar, /غير مؤكدة/);
  assert.equal(merged.price, 0);
  assert.equal(merged.price_needs_review, true);
});

test('manifest UUID collisions never drop or merge the wrong canonical row', () => {
  // The live P060 row has the UUID that the offline bulk snapshot recorded for
  // P062. Merge rules must match by group_id only.
  const p060 = row({
    id: '552fc796-11d6-5392-8643-5784b0495a5e',
    friendly_id: 'zoal-draft-20261224-66',
    group_id: 'P060',
    name: 'Gold bow square-toe sandals',
    images: ['https://cdn.example.com/gold/1.webp']
  });
  const p062 = row({
    id: 'fad02867-a3b6-50c7-bc29-f1bf3ab55e1f',
    friendly_id: 'zoal-draft-20261224-67',
    group_id: 'P062',
    name: 'Gold bow sandals (second set)',
    images: ['https://cdn.example.com/gold/2.webp']
  });
  const result = canonicalizeCatalogProducts([p060, p062]);
  assert.equal(result.removedDuplicates, 1);
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].id, '552fc796-11d6-5392-8643-5784b0495a5e');
  assert.equal(result.products[0].group_id, 'P060');
  assert.deepEqual(result.products[0].images, [
    'https://cdn.example.com/gold/1.webp',
    'https://cdn.example.com/gold/2.webp'
  ]);
});

test('API canonicalization merges Jaune d\'Oeuf jar and box rows and keeps valid price', () => {
  const p012 = row({
    id: 'db-p012',
    group_id: 'P012',
    name: "Jaune d'Oeuf face and body cream jar",
    price: 89,
    images: ['https://cdn.example.com/jaune/jar.webp']
  });
  const p019 = row({
    id: 'db-p019',
    group_id: 'P019',
    name: "Jaune d'Oeuf treating and clarifying cream box",
    price: 0,
    images: ['https://cdn.example.com/jaune/box.webp']
  });
  const result = canonicalizeCatalogProducts([p012, p019]);
  assert.equal(result.products.length, 1);
  const merged = result.products[0];
  assert.deepEqual(merged.images, [
    'https://cdn.example.com/jaune/jar.webp',
    'https://cdn.example.com/jaune/box.webp'
  ]);
  assert.equal(merged.name, "Jaune d'Oeuf Face and Body Cream");
  assert.equal(merged.nameAr, 'كريم الوجه والجسم من Jaune d\'Oeuf');
  assert.equal(merged.price, 89);
  assert.equal(merged.price_needs_review, false);
});

test('unrelated published products stay unchanged, including price and images', () => {
  const live = row({
    id: 'custom-prod-1',
    name: 'Legit Update',
    description: 'Original description',
    price: 0,
    images: ['https://cdn.example.com/live/1.webp'],
    status: 'Published'
  });
  const { products } = canonicalizeCatalogProducts([live]);
  assert.equal(products.length, 1);
  assert.equal(products[0].name, 'Legit Update');
  assert.equal(products[0].description, 'Original description');
  assert.deepEqual(products[0].images, ['https://cdn.example.com/live/1.webp']);
  assert.equal(products[0].product_group_id, undefined);
});

test('reviewed groups missing from the offline snapshot still get bilingual copy', () => {
  const p011 = row({
    id: 'db-p011',
    group_id: 'P011',
    name: 'Kalea exfoliating soap box',
    images: ['https://cdn.example.com/p011/1.webp']
  });
  const { products } = canonicalizeCatalogProducts([p011]);
  assert.equal(products.length, 1);
  assert.equal(products[0].name, 'Kalea Exfoliating Soap Box');
  assert.equal(products[0].nameAr, 'صابون كاليا المقشر في علبة');
  assert.ok(products[0].title_ar.length > 0);
  assert.ok(products[0].description_ar.length > 0);
});

test('a duplicate row without its canonical row in the same page still gets canonical copy', () => {
  const p062 = row({
    id: 'db-p062',
    group_id: 'P062',
    name: 'Gold bow sandals (second set)',
    images: ['https://cdn.example.com/gold/3.webp']
  });
  const result = canonicalizeCatalogProducts([p062]);
  assert.equal(result.removedDuplicates, 0);
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].name, 'Gold Bow Square-Toe Sandals');
  assert.equal(result.products[0].product_group_id, 'P060');
});

test('mixed P016 row splits into two clean single-product cards and drops mixed photos', () => {
  const base = 'https://jglveforpqhioxpambbq.supabase.co/storage/v1/object/public/products/products/drafts/zoal-batch-20261224/civic-lemon-cream-and-civic-cream-mixed-photos';
  const p016 = row({
    id: 'db-p016',
    friendly_id: 'zoal-draft-20261224-24',
    group_id: 'P016',
    name: 'Civic Lemon Cream and Civic Cream (mixed photos)',
    images: [
      `${base}/IMG_20260614_220027.webp`,
      `${base}/IMG_20260614_220034.webp`,
      `${base}/IMG_20260614_220040.webp`,
      `${base}/IMG_20260614_220050.webp`,
      `${base}/IMG_20260614_220057.webp`
    ]
  });
  const result = canonicalizeCatalogProducts([p016]);
  assert.equal(result.products.length, 2);
  const lemon = result.products.find((product) => product.group_id === 'P016A');
  const cream = result.products.find((product) => product.group_id === 'P016B');
  assert.ok(lemon, 'missing Civic Lemon card');
  assert.ok(cream, 'missing Civic Cream card');
  assert.equal(lemon.name, 'Civic Lemon Cream 40 g');
  assert.equal(cream.name, 'Civic Cream 40 g');
  assert.equal(lemon.nameAr, 'كريم سيفيك بالليمون ٤٠ جم');
  assert.equal(cream.nameAr, 'كريم سيفيك ٤٠ جم');
  assert.deepEqual(lemon.images, [`${base}/IMG_20260614_220034.webp`]);
  assert.deepEqual(cream.images, [`${base}/IMG_20260614_220040.webp`]);
  for (const card of [lemon, cream]) {
    assert.equal(card.review_status, 'split_single_product');
    assert.equal(card.hidden_until_review, false);
    assert.equal(card.source_group_id, 'P016');
    assert.equal(card.images.length, 1);
    assert.equal(card.price, 0);
    assert.equal(card.price_needs_review, true);
    assert.ok(card.seo_title_en.length <= 65);
    assert.ok(card.meta_description_ar.length <= 160);
  }
  for (const mixedUrl of [
    `${base}/IMG_20260614_220027.webp`,
    `${base}/IMG_20260614_220050.webp`,
    `${base}/IMG_20260614_220057.webp`
  ]) {
    assert.equal(result.products.some((product) => product.images.includes(mixedUrl)), false, `mixed photo leaked: ${mixedUrl}`);
  }
  assert.equal(result.products.some((product) => product.group_id === 'P016'), false);
});

test('persisted P016 split draft rows replace synthetic cards without duplicates and keep edits', () => {
  const base = 'https://jglveforpqhioxpambbq.supabase.co/storage/v1/object/public/products/products/drafts/zoal-batch-20261224/civic-lemon-cream-and-civic-cream-mixed-photos';
  const source = row({
    id: 'a13d7bf0-cf02-5164-9271-9092befd12d8',
    friendly_id: 'zoal-draft-20261224-24',
    group_id: 'P016',
    name: 'Civic Lemon Cream and Civic Cream (mixed photos)',
    images: [
      `${base}/IMG_20260614_220027.webp`,
      `${base}/IMG_20260614_220034.webp`,
      `${base}/IMG_20260614_220040.webp`,
      `${base}/IMG_20260614_220050.webp`,
      `${base}/IMG_20260614_220057.webp`
    ]
  });
  const persistedLemon = row({
    id: '3a4d0001-f0f7-58d1-9c6a-4ab1e7653b79',
    friendly_id: 'zoal-draft-20261224-24a',
    group_id: 'P016A',
    source_group_id: 'P016',
    name: 'Edited Civic Lemon Cream',
    nameEn: 'Edited Civic Lemon Cream',
    nameAr: 'كريم سيفيك بالليمون ٤٠ جم',
    description: 'Edited description kept from the draft row.',
    status: 'Draft',
    images: [`${base}/IMG_20260614_220034.webp`]
  });
  const persistedCream = row({
    id: '5ccc39d2-caff-5086-b30b-ab24143e453a',
    friendly_id: 'zoal-draft-20261224-24b',
    group_id: 'P016B',
    source_group_id: 'P016',
    name: 'Civic Cream 40 g',
    status: 'Draft',
    images: [`${base}/IMG_20260614_220040.webp`]
  });

  const result = canonicalizeCatalogProducts([source, persistedLemon, persistedCream]);
  assert.equal(result.products.length, 2);
  assert.equal(result.products.filter((product) => product.group_id === 'P016A').length, 1);
  assert.equal(result.products.filter((product) => product.group_id === 'P016B').length, 1);
  assert.equal(result.products.some((product) => product.group_id === 'P016'), false);
  const lemon = result.products.find((product) => product.group_id === 'P016A');
  const cream = result.products.find((product) => product.group_id === 'P016B');
  assert.equal(lemon.id, '3a4d0001-f0f7-58d1-9c6a-4ab1e7653b79');
  assert.equal(lemon.friendly_id, 'zoal-draft-20261224-24a');
  assert.equal(lemon.name, 'Edited Civic Lemon Cream');
  assert.equal(lemon.description, 'Edited description kept from the draft row.');
  assert.deepEqual(lemon.images, [`${base}/IMG_20260614_220034.webp`]);
  assert.equal(cream.id, '5ccc39d2-caff-5086-b30b-ab24143e453a');
  assert.equal(cream.friendly_id, 'zoal-draft-20261224-24b');
  assert.deepEqual(cream.images, [`${base}/IMG_20260614_220040.webp`]);
});

test('mixed-product rows without a clean photo stay hidden_until_review', () => {
  const p102 = row({
    id: 'db-p102',
    group_id: 'P102',
    name: 'Patterned scarves set A (multi-product photos)',
    status: 'Published',
    is_active: true,
    visibility: 'Public',
    images: ['https://cdn.example.com/scarves/1.webp', 'https://cdn.example.com/scarves/2.webp']
  });
  const result = canonicalizeCatalogProducts([p102]);
  assert.equal(result.products.length, 1);
  const hidden = result.products[0];
  assert.equal(hidden.review_status, 'hidden_until_review');
  assert.equal(hidden.hidden_until_review, true);
  assert.equal(hidden.catalog_visibility, 'hidden_until_review');
  assert.equal(hidden.visibility, 'hidden');
  assert.equal(hidden.status, 'Hidden');
  assert.equal(hidden.is_active, false);
  assert.equal(hidden.isActive, false);
  assert.equal(hidden.published, false);
  assert.equal(hidden.price, 0);
  assert.equal(hidden.price_needs_review, true);
  assert.ok(hidden.seo_title_en.length <= 65);
  assert.ok(hidden.meta_description_ar.length <= 160);
});
