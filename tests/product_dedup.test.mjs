import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeImageKey,
  collectProductImages,
  deduplicateCatalogProducts
} from '../src/lib/productDedup.ts';
import {
  getCatalogCopy,
  stripQaNameNoise
} from '../src/lib/productCatalogEnrichment.ts';

const baseProduct = (overrides = {}) => ({
  id: 'p-1',
  name: 'Product',
  description: '',
  subDescription: '',
  price: 0,
  category: 'fashion',
  images: [],
  specifications: {},
  story: '',
  rating: 0,
  reviews: [],
  inventory: 0,
  ...overrides
});

test('image keys remove Copy/size noise for gallery dedup but keep real angles', () => {
  assert.equal(
    normalizeImageKey('https://cdn.example.com/a/IMG_1%20-%20Copy%20(2).webp'),
    normalizeImageKey('https://cdn.example.com/a/IMG_1.webp')
  );
  assert.equal(normalizeImageKey('photo-800x800.jpg'), 'photo');
  assert.notEqual(normalizeImageKey('shoe_angle1.jpg'), normalizeImageKey('shoe_angle2.jpg'));
  assert.equal(normalizeImageKey('shoe_angle1.jpg', true), normalizeImageKey('shoe_angle2.jpg', true));
  assert.equal(normalizeImageKey('shoe-1.jpg', true), normalizeImageKey('shoe-2.jpg', true));
});

test('duplicate Copy photos are removed from one product gallery and primary stays first', () => {
  const images = [
    'https://cdn.example.com/p/IMG_479.webp',
    'https://cdn.example.com/p/IMG_480.webp',
    'https://cdn.example.com/p/IMG_170722.webp',
    'https://cdn.example.com/p/IMG_170722 - Copy.webp',
    'https://cdn.example.com/p/IMG_170722 - Copy (2).webp',
    'https://cdn.example.com/p/IMG_170727.webp'
  ];
  const result = deduplicateCatalogProducts([
    baseProduct({ id: 'p105', name: 'Patterned scarves set D (multi-product photos, includes duplicate/Copy filenames)', group_id: 'P105', images })
  ]);
  assert.equal(result.products.length, 1);
  assert.deepEqual(result.products[0].images, [
    'https://cdn.example.com/p/IMG_479.webp',
    'https://cdn.example.com/p/IMG_480.webp',
    'https://cdn.example.com/p/IMG_170722.webp',
    'https://cdn.example.com/p/IMG_170727.webp'
  ]);
  assert.equal(result.duplicateImageCount, 2);
  assert.equal(result.products[0].name, 'Patterned Scarves Set D');
  assert.match(result.products[0].nameAr, /أوشحة/);
});

test('alias pair P060 + P062 merges into one card with both photo sets in the gallery', () => {
  const p060 = baseProduct({
    id: 'id-60',
    friendly_id: 'zoal-draft-20261224-65',
    group_id: 'P060',
    name: 'Gold bow square-toe sandals',
    seoSlug: 'gold-bow-square-toe-sandals',
    images: ['https://cdn.example.com/p060/a.webp', 'https://cdn.example.com/p060/b.webp']
  });
  const p062 = baseProduct({
    id: 'id-62',
    friendly_id: 'zoal-draft-20261224-66',
    group_id: 'P062',
    name: 'Gold bow sandals (second set)',
    seoSlug: 'gold-bow-sandals-second-set',
    images: ['https://cdn.example.com/p062/c.webp', 'https://cdn.example.com/p062/d.webp']
  });
  const result = deduplicateCatalogProducts([p062, p060]);
  assert.equal(result.products.length, 1);
  const merged = result.products[0];
  assert.equal(merged.id, 'id-60');
  assert.equal(result.removedCardCount, 1);
  assert.deepEqual(merged.images, [
    'https://cdn.example.com/p060/a.webp',
    'https://cdn.example.com/p060/b.webp',
    'https://cdn.example.com/p062/c.webp',
    'https://cdn.example.com/p062/d.webp'
  ]);
  assert.equal(merged.image, 'https://cdn.example.com/p060/a.webp');
  assert.equal(merged.image_url, 'https://cdn.example.com/p060/a.webp');
  assert.equal(merged.product_group_id, 'P060');
  assert.deepEqual(merged.merged_product_ids, ['id-62']);
  assert.equal(merged.title_en, 'Gold Bow Square-Toe Sandals');
  assert.equal(result.merges[0].confidenceScore, 0.78);
  assert.equal(result.merges[0].keptSlug, 'gold-bow-square-toe-sandals');
  assert.deepEqual(result.merges[0].addedImages, [
    'https://cdn.example.com/p062/c.webp',
    'https://cdn.example.com/p062/d.webp'
  ]);
});

test('alias pair P012 + P019 merges jar and box views with deterministic canonical row', () => {
  const p012 = baseProduct({
    id: 'id-12',
    friendly_id: 'zoal-draft-20261224-19',
    group_id: 'P012',
    name: "Jaune d'Oeuf face and body cream jar",
    images: ['https://cdn.example.com/p012/jar.webp']
  });
  const p019 = baseProduct({
    id: 'id-19',
    friendly_id: 'zoal-draft-20261224-26',
    group_id: 'P019',
    name: "Jaune d'Oeuf treating and clarifying cream box",
    images: ['https://cdn.example.com/p019/box.webp']
  });
  const result = deduplicateCatalogProducts([p019, p012]);
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].id, 'id-12');
  assert.equal(result.products[0].images.length, 2);
  assert.equal(result.products[0].name, "Jaune d'Oeuf Face and Body Cream");
  assert.equal(result.products[0].product_group_id, 'P012');
});

test('different color or variant SKUs are never merged', () => {
  const silver = baseProduct({
    id: 'silver',
    group_id: 'P065',
    name: 'Silver rhinestone heeled mule sandals',
    images: ['https://cdn.example.com/silver/1.webp']
  });
  const black = baseProduct({
    id: 'black',
    group_id: 'P066',
    name: 'Black rhinestone heeled mule sandals',
    images: ['https://cdn.example.com/black/1.webp']
  });
  const light = baseProduct({
    id: 'light',
    group_id: 'P046',
    name: 'Paris Collection hair cream jar (light/gold variant)',
    images: ['https://cdn.example.com/light/1.webp']
  });
  const green = baseProduct({
    id: 'green',
    group_id: 'P047',
    name: 'Paris Collection hair cream jar (green variant)',
    images: ['https://cdn.example.com/green/1.webp']
  });
  const result = deduplicateCatalogProducts([silver, black, light, green]);
  assert.equal(result.products.length, 4);
  assert.equal(result.merges.length, 0);
});

test('shared source image links duplicate rows even without an alias rule', () => {
  const first = baseProduct({
    id: 'row-a',
    name: 'Beige flat sandals',
    images: ['https://cdn.example.com/src/IMG_100_front.webp', 'https://cdn.example.com/src/IMG_101_side.webp']
  });
  const second = baseProduct({
    id: 'row-b',
    name: 'Beige sandals with buckle',
    images: ['https://cdn.example.com/src/IMG_100_front.webp']
  });
  const result = deduplicateCatalogProducts([first, second]);
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].images.length, 2);
  assert.equal(result.merges[0].confidenceScore, 0.95);
});

test('catalog copy is bilingual and QA noise is removed', () => {
  const result = deduplicateCatalogProducts([
    baseProduct({
      id: 'p53',
      group_id: 'P053',
      name: 'Beige flat sandals with dark stone-tone buckle',
      images: ['https://cdn.example.com/a.webp', 'https://cdn.example.com/b.webp']
    })
  ]);
  const product = result.products[0];
  assert.equal(product.name, 'Beige Flat Sandals with Dark Stone-Tone Buckle');
  assert.equal(product.title_en, 'Beige Flat Sandals with Dark Stone-Tone Buckle');
  assert.equal(product.title_ar, 'صنادل مسطحة بيج بإبزيم بلون حجري داكن');
  assert.ok(product.description.includes('not confirmed'));
  assert.ok(product.description_ar.includes('غير مؤكدة'));
  assert.ok(product.shortDescription.length > 0);
  assert.ok(product.short_description_ar.length > 0);
  assert.equal(product.price_needs_review, true);

  assert.equal(stripQaNameNoise('Black slip-on dress shoes (brand unverified)'), 'Black slip-on dress shoes');
  assert.equal(stripQaNameNoise('Gold bow sandals (second set)'), 'Gold bow sandals');
  assert.equal(
    stripQaNameNoise('Patterned scarves set D (multi-product photos, includes duplicate/Copy filenames)'),
    'Patterned scarves set D'
  );
  assert.equal(stripQaNameNoise('Carotone lotion bottle'), 'Carotone lotion bottle');
});

test('catalog copy matches verified sample copy and keeps valid prices', () => {
  const copy = getCatalogCopy('P067', 'LISBO black square-toe slide sandals', 6);
  assert.equal(copy.nameEn, 'LISBO Black Square-Toe Slide Sandals with Gold-Tone Trim');
  assert.equal(copy.nameAr, 'ليزبو صندل أسود مربع المقدمة بخطوط ذهبية');
  assert.match(copy.descriptionEn, /LISBO/);
  assert.match(copy.descriptionAr, /ليزبو/);

  const result = deduplicateCatalogProducts([
    baseProduct({ id: 'priced', group_id: 'P067', name: 'LISBO sandals', price: 149, images: ['https://cdn.example.com/1.webp'] })
  ]);
  assert.equal(result.products[0].price, 149);
  assert.equal(result.products[0].price_needs_review, false);
});

test('gallery image collection keeps first primary and removes exact duplicates', () => {
  const images = collectProductImages({
    images: ['https://cdn.example.com/a/x.webp', 'https://cdn.example.com/a/x.webp'],
    image_urls: ['https://cdn.example.com/a/y.webp'],
    image: 'https://cdn.example.com/a/x.webp',
    image_gallery: [{ public_url: 'https://cdn.example.com/a/y.webp' }]
  });
  assert.deepEqual(images, ['https://cdn.example.com/a/x.webp', 'https://cdn.example.com/a/y.webp']);
});
