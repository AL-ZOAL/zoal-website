import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

process.env.DATABASE_URL = '';
process.env.ENABLE_MOCK_SHIPPING = 'false';

const { injectServerSEO } = await import('../backend/seo.ts');
const { ZOAL_BRAND, ZOAL_BRANCHES } = await import('../src/constants.ts');

const HOST = 'www.alzoal.sa';
const ORIGIN = `https://${HOST}`;
const TEMPLATE = '<!doctype html><html><head><title>Old</title></head><body>ok</body></html>';

function request(pathname, query = {}) {
  return {
    path: pathname,
    query,
    get(name) {
      return String(name).toLowerCase() === 'host' ? HOST : undefined;
    }
  };
}

function jsonLd(html, id) {
  const match = new RegExp(`<script\\b[^>]*\\bid=["']${id}["'][^>]*>([\\s\\S]*?)<\\/script>`, 'i').exec(html);
  assert.ok(match, `missing JSON-LD script ${id}`);
  return JSON.parse(match[1]);
}

test('brand schema uses the canonical ZOAL | زول name and approved alternate names', async () => {
  const { html } = await injectServerSEO(TEMPLATE, request('/'));
  const organization = jsonLd(html, 'schema-organization');
  const store = jsonLd(html, 'schema-localbusiness');
  const website = jsonLd(html, 'schema-website');
  const breadcrumb = jsonLd(html, 'schema-breadcrumb');

  for (const schema of [organization, store, website]) {
    assert.equal(schema.name, 'ZOAL | زول');
    assert.deepEqual(schema.alternateName, ['AL-ZOAL', 'متجر زول', 'زول']);
  }
  assert.equal(ZOAL_BRAND.canonicalName, 'ZOAL | زول');
  assert.ok(organization['@type'].includes('Organization'));
  assert.ok(organization['@type'].includes('Store'));
  assert.equal(breadcrumb.name, 'ZOAL | زول');
  assert.doesNotMatch(JSON.stringify({ organization, store, website }), /الزامل|أزول جازان|الزلال|zealous north/i);
});

test('Organization and Store list Al Hofuf and Dammam addresses with SA country', async () => {
  const { html } = await injectServerSEO(TEMPLATE, request('/'));
  const organization = jsonLd(html, 'schema-organization');
  const store = jsonLd(html, 'schema-localbusiness');
  const expected = ZOAL_BRANCHES.map((branch) => branch.addressLocality);
  assert.deepEqual(expected, ['Al Hofuf', 'Dammam']);

  for (const schema of [organization, store]) {
    for (const branch of ZOAL_BRANCHES) {
      const location = schema.location.find((item) => item.address.addressLocality === branch.addressLocality);
      assert.ok(location, `missing location ${branch.addressLocality}`);
      assert.equal(location.address.addressRegion, branch.addressRegion);
      assert.equal(location.address.addressCountry, 'SA');
    }
  }
});

test('home metadata uses the canonical brand and clean hreflang URLs', async () => {
  const en = await injectServerSEO(TEMPLATE, request('/'));
  const ar = await injectServerSEO(TEMPLATE, request('/ar'));
  assert.match(en.html, /<title>ZOAL \| زول \| Al Hofuf/);
  assert.match(en.html, /<meta property="og:site_name" content="ZOAL \| زول"/);
  assert.match(en.html, /<link rel="canonical" href="https:\/\/www\.alzoal\.sa\/" \/>/);
  assert.match(en.html, /<link rel="alternate" hreflang="en" href="https:\/\/www\.alzoal\.sa\/" \/>/);
  assert.match(en.html, /<link rel="alternate" hreflang="ar" href="https:\/\/www\.alzoal\.sa\/ar" \/>/);
  assert.match(en.html, /<link rel="alternate" hreflang="x-default" href="https:\/\/www\.alzoal\.sa\/" \/>/);
  assert.match(ar.html, /<title>ZOAL \| زول الهفوف/);
  assert.match(ar.html, /<link rel="canonical" href="https:\/\/www\.alzoal\.sa\/ar" \/>/);
});

test('Product schema omits offers.price for a 0.00 SAR item', async () => {
  const { html } = await injectServerSEO(TEMPLATE, request('/store', { product: 'c1' }));
  const product = jsonLd(html, 'schema-product');
  assert.equal(product.offers.price, undefined);
  assert.equal(product.offers.priceCurrency, 'SAR');
  assert.equal(product.aggregateRating, undefined);
});

test('GSC entity audit report is present and valid', () => {
  const report = JSON.parse(fs.readFileSync(new URL('../out/gsc-entity-audit.json', import.meta.url), 'utf8'));
  assert.equal(report.brand_entity.canonical_name, 'ZOAL | زول');
  assert.deepEqual(report.brand_entity.alternate_name, ['AL-ZOAL', 'متجر زول', 'زول']);
  assert.equal(report.checks.all_valid, true);
  assert.equal(report.checks.schema_checks.product_offers_price_omitted_for_zero_price, true);
  for (const query of ['فروع شركة الزامل', 'zealous north near me', 'الزلال', 'أزول جازان']) {
    assert.ok(report.query_policy.exclude_from_target_keywords_and_no_landing_pages.includes(query));
  }
});
