import test from 'node:test';
import assert from 'node:assert/strict';

import { analyzeAdminCatalog } from '../scripts/verify-admin-products.ts';

function makeProduct(overrides = {}) {
  return {
    id: `p_${Math.random().toString(36).slice(2, 10)}`,
    group_id: 'P060',
    product_group_id: 'P060',
    name: 'Gold Bow Square-Toe Sandals',
    name_en: 'Gold Bow Square-Toe Sandals',
    nameAr: 'صنادل مربعة المقدمة ذهبية بقوص',
    name_ar: 'صنادل مربعة المقدمة ذهبية بقوص',
    title_en: 'Gold Bow Square-Toe Sandals',
    titleAr: 'صنادل مربعة المقدمة ذهبية بقوص',
    title_ar: 'صنادل مربعة المقدمة ذهبية بقوص',
    description_en: 'Gold bow square-toe sandals shown from several angles.',
    descriptionAr: 'صنادل مربعة المقدمة ذهبية القوق، تظهر من عدة زوايا.',
    description_ar: 'صنادل مربعة المقدمة ذهبية القوق، تظهر من عدة زوايا.',
    short_description_en: 'Gold bow square-toe sandals.',
    short_descriptionAr: 'صنادل مربعة المقدمة ذهبية.',
    short_description_ar: 'صنادل مربعة المقدمة ذهبية.',
    price: 0,
    price_needs_review: true,
    hidden_until_review: false,
    review_status: 'pending',
    images: ['https://cdn.example.com/1.webp', 'https://cdn.example.com/2.webp'],
    merged_product_ids: ['d1', 'd2'],
    ...overrides
  };
}

test('admin catalog analyzer keeps P060 merged gallery and P016 split rows', () => {
  const products = [
    makeProduct({
      id: 'p060',
      group_id: 'P060',
      product_group_id: 'P060',
      name: 'Gold Bow Square-Toe Sandals',
      name_en: 'Gold Bow Square-Toe Sandals',
      nameAr: 'صنادل مربعة المقدمة ذهبية بقوص',
      name_ar: 'صنادل مربعة المقدمة ذهبية بقوص',
      images: [
        'https://cdn.example.com/1.webp',
        'https://cdn.example.com/2.webp',
        'https://cdn.example.com/3.webp',
        'https://cdn.example.com/4.webp',
        'https://cdn.example.com/5.webp',
        'https://cdn.example.com/6.webp',
        'https://cdn.example.com/7.webp',
        'https://cdn.example.com/8.webp',
        'https://cdn.example.com/9.webp',
        'https://cdn.example.com/10.webp',
        'https://cdn.example.com/11.webp',
        'https://cdn.example.com/12.webp',
        'https://cdn.example.com/13.webp',
        'https://cdn.example.com/14.webp',
        'https://cdn.example.com/15.webp',
        'https://cdn.example.com/16.webp'
      ],
      merged_product_ids: ['d1', 'd2'],
      price: 120
    }),
    makeProduct({
      id: 'p016a',
      group_id: 'P016A',
      images: ['https://cdn.example.com/016a.webp']
    }),
    makeProduct({
      id: 'p016b',
      group_id: 'P016B',
      images: ['https://cdn.example.com/016b.webp']
    }),
    makeProduct({
      id: 'p011',
      group_id: 'P011',
      product_group_id: 'P011',
      name: 'Kalea Exfoliating Soap Box',
      name_en: 'Kalea Exfoliating Soap Box',
      nameAr: 'صابون كاليا المقشر في علبة',
      name_ar: 'صابون كاليا المقشر في علبة',
      images: ['https://cdn.example.com/p011.webp'],
      friendly_id: 'zoal-draft-20261224-19'
    }),
    makeProduct({
      id: 'p_hidden',
      group_id: 'P008',
      product_group_id: 'P008',
      hidden_until_review: true,
      review_status: 'hidden_until_review',
      price: 0,
      price_needs_review: true
    }),
    makeProduct({
      id: 'p_bilingual_missing',
      group_id: 'P099',
      name: 'Missing Arabic product',
      name_en: 'Missing Arabic product'
    })
  ];

  const payload = {
    pagination: { total: products.length },
    products
  };

  const analysis = analyzeAdminCatalog(payload);

  assert.equal(analysis.count, products.length);
  assert.equal(analysis.total, products.length);
  assert.deepEqual(analysis.duplicate_ids, []);
  assert.deepEqual(analysis.hidden_review_groups, ['P008']);
  assert.equal(analysis.checks.pagination_total_matches_count, true);
  assert.equal(analysis.checks.canonical_names_use_english_field, true);
  assert.equal(analysis.checks.merged_gallery_present, true);
  assert.equal(analysis.checks.p060_merged_card.present, true);
  assert.ok(analysis.checks.p060_merged_card.images >= 16);
  assert.ok(analysis.checks.p060_merged_card.merged_ids >= 1);
  assert.equal(analysis.checks.p016_split_cards_kept.both_present, true);
  assert.equal(analysis.checks.p016_split_cards_kept.separate_galleries, true);
  const p016a = analysis.checks.p016_split_cards_kept.p016a;
  assert.ok(p016a, 'P016A split card must be present in the analyzer output');
  assert.equal(p016a.images, 1);
  assert.ok(
    typeof p016a.name === 'string' && p016a.name.length > 0,
    'P016A split card must carry a non-empty name'
  );

  const p016b = analysis.checks.p016_split_cards_kept.p016b;
  assert.ok(p016b, 'P016B split card must be present in the analyzer output');
  assert.equal(p016b.images, 1);
  assert.ok(
    typeof p016b.name === 'string' && p016b.name.length > 0,
    'P016B split card must carry a non-empty name'
  );

  const p011 = analysis.checks.p011_manifest_card;
  assert.ok(p011, 'P011 manifest card must be present in the analyzer output');
  assert.equal(p011.name, 'Kalea Exfoliating Soap Box');
  assert.equal(p011.name_ar, 'صابون كاليا المقشر في علبة');
  assert.equal(p011.images, 1);
  assert.equal(p011.friendly_id, 'zoal-draft-20261224-19');
  assert.equal(analysis.checks.hidden_review_cards.count, 1);
  assert.ok(
    analysis.checks.zero_price_cards >= 1,
    'products at 0.00 SAR should be counted by the analyzer'
  );
});

test('admin catalog analyzer rejects duplicate ids and reports bilingual gaps', () => {
  const products = [
    makeProduct({ id: 'dup-1', group_id: 'P060' }),
    makeProduct({ id: 'dup-1', group_id: 'P016A' }),
    makeProduct({ id: 'dup-2', group_id: 'P016B' }),
    makeProduct({ id: 'dup-3', group_id: 'P099', name: 'Missing Arabic dup', name_en: 'Missing Arabic dup' })
  ];

  const analysis = analyzeAdminCatalog({
    pagination: { total: products.length },
    products
  });

  assert.ok(analysis.duplicate_ids.length > 0);
  assert.ok(
    analysis.bilingual_missing_ids.length > 0,
    'analyzer must flag products missing Arabic copy'
  );
  assert.ok(
    analysis.duplicate_ids.length > 0,
    'analyzer must flag duplicate product ids'
  );
  assert.equal(analysis.checks.ids_unique, false);
  assert.equal(analysis.checks.bilingual_copy_complete, false);
});
