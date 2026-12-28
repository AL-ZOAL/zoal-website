import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

process.env.DATABASE_URL = '';
process.env.ENABLE_MOCK_SHIPPING = 'false';

const {
  buildCatalogSeo,
  resolveSeoCategory,
  NATIONAL_GCC_CATEGORIES,
  CATEGORY_LABELS
} = await import('../src/lib/catalogSeo.ts');
const { canonicalizeCatalogProducts } = await import('../server/productCanonicalization.ts');
const { injectServerSEO } = await import('../backend/seo.ts');

const HOST = 'www.alzoal.sa';
const ORIGIN = `https://${HOST}`;
const TEMPLATE = '<!doctype html><html><head><title>Old</title></head><body>ok</body></html>';

function request(path, query = {}) {
  return {
    path,
    query,
    get(name) {
      return String(name).toLowerCase() === 'host' ? HOST : undefined;
    }
  };
}

function attr(tag, name) {
  return (new RegExp(`\\b${name}=["']([^"']*)["']`, 'i').exec(tag)?.[1] || '').replace(/&amp;/g, '&');
}

function meta(html, name) {
  const tag = (html.match(/<meta\b[^>]*>/gi) || []).find((item) => attr(item, 'name') === name);
  return tag ? attr(tag, 'content') : '';
}

function title(html) {
  const raw = /<title>([\s\S]*?)<\/title>/i.exec(html)?.[1] || '';
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function jsonLd(html, id) {
  const match = new RegExp(`<script\\b[^>]*\\bid=["']${id}["'][^>]*>([\\s\\S]*?)<\\/script>`, 'i').exec(html);
  assert.ok(match, `missing JSON-LD ${id}`);
  return JSON.parse(match[1]);
}

function keywords(value) {
  return value.split(',').map((part) => part.trim()).filter(Boolean);
}

test('scope rules expand only thobes-mens-wear, premium-collections and bakery-snacks', () => {
  assert.deepEqual(NATIONAL_GCC_CATEGORIES, ['thobes-mens-wear', 'premium-collections', 'bakery-snacks']);

  const nationalCases = [
    { category: 'thobes', nameEn: 'Luxury Sudanese White Thobe' },
    { category: 'fashion', kind: 'footwear', nameEn: 'Gold Bow Sandals' },
    { category: 'fashion', kind: 'fragrance', nameEn: 'Al-Nuaim Attar' },
    { category: 'bakery', nameEn: 'Traditional Hoboz Bread' }
  ];
  for (const input of nationalCases) {
    const seo = buildCatalogSeo({ ...input, nameAr: 'منتج', shortDescriptionEn: 'Short product copy.' });
    assert.equal(seo.scope, 'national_gcc_expanded', `${input.nameEn} scope`);
    assert.ok(seo.seo_keywords_en.includes('Saudi Arabia') || seo.seo_keywords_en.includes('GCC'));
  }

  const localCases = [
    { category: 'coffee', nameEn: 'ZOAL Royal Saffron Gold Latte' },
    { category: 'market', kind: 'food', nameEn: 'Packaged Food Pouch with Arabic Label' },
    { category: 'fashion', kind: 'beauty', nameEn: 'Cactus Hair Cream' },
    { category: 'cosmetics-care', nameEn: 'Cactus Hair Cream' }
  ];
  for (const input of localCases) {
    const seo = buildCatalogSeo({ ...input, nameAr: 'منتج', shortDescriptionEn: 'Short product copy.' });
    assert.equal(seo.scope, 'local_and_diaspora', `${input.nameEn} scope`);
    assert.match(seo.image_alt_en, /Al Hofuf/);
  }

  assert.equal(resolveSeoCategory('fashion', 'footwear', 'Sandals'), 'thobes-mens-wear');
  assert.equal(resolveSeoCategory('fashion', 'watch', 'Quartz Wristwatch'), 'premium-collections');
  assert.equal(resolveSeoCategory('market', '', 'Packaged Food Pouch'), 'market-grocery');
});

test('SEO builder returns clean bilingual fields within title and meta limits', () => {
  const images = [
    'https://cdn.example.com/gold/1.webp',
    'https://cdn.example.com/gold/2.webp',
    'https://cdn.example.com/gold/3.webp'
  ];
  const seo = buildCatalogSeo({
    groupId: 'P060',
    category: 'fashion',
    nameEn: 'Gold bow square-toe sandals (second set)',
    nameAr: 'صنادل مربعة المقدمة ذهبية بقوس',
    titleEn: 'Gold Bow Square-Toe Sandals (brand unverified) (multi-product photos)',
    titleAr: 'صنادل مربعة المقدمة ذهبية بقوس (brand unverified)',
    shortDescriptionEn: 'Gold bow square-toe sandals with a gold-tone trim line (brand unverified).',
    shortDescriptionAr: 'صنادل ذهبية بقوس ومقدمة مربعة مع خط ذهبي. الخامة غير مؤكدة.',
    images
  });

  assert.equal(seo.category, 'thobes-mens-wear');
  assert.equal(seo.scope, 'national_gcc_expanded');
  assert.ok(seo.seo_title_en.length <= 65, `EN title length ${seo.seo_title_en.length}`);
  assert.ok(seo.seo_title_ar.length <= 65, `AR title length ${seo.seo_title_ar.length}`);
  assert.ok(seo.meta_description_en.length <= 160, `EN meta length ${seo.meta_description_en.length}`);
  assert.ok(seo.meta_description_ar.length <= 160, `AR meta length ${seo.meta_description_ar.length}`);
  for (const value of [seo.seo_title_en, seo.seo_title_ar, seo.meta_description_en, seo.meta_description_ar]) {
    assert.doesNotMatch(value, /brand unverified|multi-product photos|second set|\(brand|\(multi/i);
  }
  assert.match(seo.meta_description_en, /Al Hofuf/);
  assert.match(seo.meta_description_en, /Saudi Arabia/);
  assert.match(seo.seo_keywords_en, /menswear Saudi Arabia/i);
  assert.match(seo.seo_keywords_ar, /ملابس رجالية/);
  assert.equal(seo.image_alts_en.length, 3);
  assert.equal(seo.image_alts_ar.length, 3);
  assert.equal(seo.image_alt_en, seo.image_alts_en[0]);
  assert.match(seo.image_alt_en, /Gold Bow Square-Toe Sandals/);
  assert.match(seo.image_alts_en[1], /view 2/);
  assert.match(seo.image_alts_ar[2], /صورة 3/);

  for (const [lang, raw] of [['en', seo.seo_keywords_en], ['ar', seo.seo_keywords_ar]]) {
    const list = keywords(raw);
    assert.equal(list.length, new Set(list.map((item) => item.toLowerCase())).size, `${lang} keyword duplicates`);
    assert.ok(list.length <= 12, `${lang} keyword count`);
  }
});

test('local and community copy stays natural and bakery scope keeps pickup wording', () => {
  const market = buildCatalogSeo({
    groupId: 'P073',
    category: 'market',
    nameEn: 'Packaged Food Pouch with Arabic Label',
    nameAr: 'كيس طعام مغلف بملصق عربي',
    shortDescriptionEn: 'Packaged food pouch with an Arabic label. Label details need review.',
    shortDescriptionAr: 'كيس طعام مغلف بملصق عربي. تفاصيل الملصق تحتاج إلى مراجعة.',
    images: ['https://cdn.example.com/food/1.webp', 'https://cdn.example.com/food/2.webp']
  });
  assert.equal(market.scope, 'local_and_diaspora');
  assert.match(market.seo_keywords_en, /Sudanese community KSA/);
  assert.match(market.seo_keywords_ar, /الجالية السودانية/);
  assert.match(market.meta_description_en, /Al Hofuf/);
  assert.match(market.meta_description_ar, /الهفوف/);

  const bakery = buildCatalogSeo({
    category: 'bakery',
    nameEn: 'Traditional Hoboz Bread',
    nameAr: 'خبز الهبوز التقليدي',
    shortDescriptionEn: 'Fresh bread baked daily.',
    shortDescriptionAr: 'خبز طازج يُخبز يومياً.',
    images: ['https://cdn.example.com/bread/1.webp']
  });
  assert.equal(bakery.scope, 'national_gcc_expanded');
  assert.match(bakery.meta_description_en, /pickup or local delivery/i);
  assert.doesNotMatch(bakery.meta_description_en, /nationwide shipping|delivery across the GCC/i);
  assert.match(bakery.seo_keywords_en, /Saudi Arabia/);
  assert.match(bakery.seo_keywords_ar, /دول الخليج/);
});

test('canonicalized API products carry SEO fields and keep price rules unchanged', () => {
  const p060 = {
    id: 'db-p060',
    group_id: 'P060',
    name: 'Gold bow square-toe sandals',
    category: 'fashion',
    price: 0,
    images: ['https://cdn.example.com/gold/1.webp', 'https://cdn.example.com/gold/2.webp']
  };
  const p062 = {
    id: 'db-p062',
    group_id: 'P062',
    name: 'Gold bow sandals (second set)',
    category: 'fashion',
    price: 0,
    images: ['https://cdn.example.com/gold/3.webp']
  };
  const result = canonicalizeCatalogProducts([p060, p062]);
  assert.equal(result.products.length, 1);
  const merged = result.products[0];
  assert.equal(merged.price, 0);
  assert.equal(merged.price_needs_review, true);
  assert.equal(merged.scope, 'national_gcc_expanded');
  assert.equal(merged.seo_category, 'thobes-mens-wear');
  assert.ok(merged.seo_title_en.length <= 65);
  assert.ok(merged.seo_title_ar.length <= 65);
  assert.ok(merged.meta_description_en.length <= 160);
  assert.ok(merged.meta_description_ar.length <= 160);
  assert.equal(merged.image_alts_en.length, merged.images.length);
  assert.equal(merged.image_alts_ar.length, merged.images.length);
  assert.equal(merged.seoMetaTitle, merged.seo_title_en);
  assert.equal(merged.seoMetaDesc, merged.meta_description_en);
  assert.equal(merged.seoMetaKeywords, merged.seo_keywords_en);
  assert.equal(merged.alt_text_en, merged.image_alt_en);
  assert.equal(merged.alt_text_ar, merged.image_alt_ar);

  const local = canonicalizeCatalogProducts([{
    id: 'db-p073',
    group_id: 'P073',
    name: 'Packaged food pouch',
    category: 'market',
    price: 0,
    images: ['https://cdn.example.com/food/1.webp']
  }]).products[0];
  assert.equal(local.scope, 'local_and_diaspora');
  assert.equal(local.seo_category, 'market-grocery');
});

test('dry-run SEO audit report covers samples, keywords, canonicals and manual reviews', async () => {
  const report = JSON.parse(await readFile(new URL('../out/seo-audit-report.json', import.meta.url), 'utf8'));
  assert.equal(report.dry_run, true);
  assert.equal(report.validation.all_valid, true);
  assert.equal(report.validation.title_length_violations.length, 0);
  assert.equal(report.validation.meta_description_length_violations.length, 0);
  assert.equal(report.validation.qa_tag_leaks.length, 0);
  assert.equal(report.validation.keyword_stuffing.detected, false);
  assert.equal(report.validation.scope_policy.valid, true);
  assert.equal(report.validation.canonical_check.valid, true);
  assert.equal(report.validation.canonical_check.broken_canonicals.length, 0);
  assert.ok(report.validation.canonical_check.checked_urls >= 200);
  assert.equal(report.summary.total_products_audited, report.summary.draft_manifest_products + report.summary.published_static_products);
  assert.equal(report.summary.draft_manifest_products, 107);
  assert.equal(report.summary.published_static_products, 12);
  assert.equal(report.summary.scope_counts.national_gcc_expanded + report.summary.scope_counts.local_and_diaspora, report.summary.total_products_audited);

  for (const category of Object.keys(CATEGORY_LABELS)) {
    assert.ok(category in report.counts_by_category, `missing count for ${category}`);
    assert.ok(Array.isArray(report.sample_outputs_by_category[category]), `missing samples for ${category}`);
  }
  for (const category of NATIONAL_GCC_CATEGORIES) {
    assert.equal(report.counts_by_category[category].scope, 'national_gcc_expanded');
    assert.ok(report.sample_outputs_by_category[category].length > 0, `sample missing for ${category}`);
    for (const sample of report.sample_outputs_by_category[category]) {
      assert.equal(sample.scope, 'national_gcc_expanded');
      assert.ok(sample.seo_title_en.length <= 65);
      assert.ok(sample.seo_title_ar.length <= 65);
      assert.ok(sample.meta_description_en.length <= 160);
      assert.ok(sample.meta_description_ar.length <= 160);
      assert.equal(sample.canonical_en, `${ORIGIN}/store?product=${encodeURIComponent(sample.id)}`);
      assert.equal(sample.canonical_ar, `${ORIGIN}/ar/store?product=${encodeURIComponent(sample.id)}`);
    }
  }
  for (const category of ['coffee-house', 'market-grocery', 'cosmetics-care']) {
    assert.equal(report.counts_by_category[category].scope, 'local_and_diaspora');
    assert.ok(report.sample_outputs_by_category[category].length > 0, `sample missing for ${category}`);
  }
  assert.equal(report.summary.manual_review_counts.zero_price_items, 107);
  assert.equal(report.items_needing_manual_label_or_brand_verification.zero_price_review.length, 107);
  assert.ok(report.items_needing_manual_label_or_brand_verification.brand_verification.length > 0);
  assert.ok(report.items_needing_manual_label_or_brand_verification.label_verification.length > 0);
  assert.equal(report.items_needing_manual_label_or_brand_verification.low_confidence_reviews.length, 21);
  assert.equal(report.validation.mixed_product_review.valid, true);
  assert.equal(report.summary.manual_review_counts.review_decisions, 22);
  assert.equal(report.summary.manual_review_counts.hidden_until_review, 6);
  assert.equal(report.summary.manual_review_counts.split_into_clean_cards, 2);
  assert.deepEqual(
    report.items_needing_manual_label_or_brand_verification.hidden_until_review.map((entry) => entry.group_id).sort(),
    ['P008', 'P036', 'P102', 'P103', 'P104', 'P105']
  );
});

test('server-rendered product metadata uses bilingual catalog SEO and schema image alt text', async () => {
  const en = await injectServerSEO(TEMPLATE, request('/store', { product: 'c1' }));
  assert.equal(en.status, 200);
  assert.equal(title(en.html), 'ZOAL Royal Saffron Gold Latte | ZOAL Al Hofuf');
  assert.ok(meta(en.html, 'description').length <= 160);
  assert.match(meta(en.html, 'keywords'), /specialty coffee Al Hofuf/i);
  const enSchema = jsonLd(en.html, 'schema-product');
  assert.equal(enSchema.inLanguage, 'en');
  assert.equal(enSchema.category, 'Coffee House');
  assert.match(enSchema.keywords, /Coffee house Al Hofuf/);
  assert.ok(Array.isArray(enSchema.image));
  assert.equal(enSchema.image[0]['@type'], 'ImageObject');
  assert.match(enSchema.image[0].caption, /ZOAL Royal Saffron Gold Latte at ZOAL Al Hofuf/);
  assert.equal(enSchema.image.length, 2);
  assert.equal(enSchema.aggregateRating, undefined);
  assert.equal(enSchema.brand, undefined);

  const ar = await injectServerSEO(TEMPLATE, request('/ar/store', { product: 'c1' }));
  assert.equal(ar.status, 200);
  assert.equal(title(ar.html), 'لاتيه زول الملكي بالزعفران | زول الهفوف');
  assert.match(meta(ar.html, 'keywords'), /قهوة مختصة/);
  const arSchema = jsonLd(ar.html, 'schema-product');
  assert.equal(arSchema.inLanguage, 'ar-SA');
  assert.equal(arSchema.category, CATEGORY_LABELS['coffee-house'].ar);
  assert.equal(arSchema.image[0].caption, 'لاتيه زول الملكي بالزعفران في زول الهفوف');
  assert.equal(arSchema.brand, undefined);
});
