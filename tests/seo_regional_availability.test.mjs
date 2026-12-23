import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Keep this suite offline, like the other SEO tests.
process.env.DATABASE_URL = '';
process.env.ENABLE_MOCK_SHIPPING = 'false';

const { injectServerSEO } = await import('../backend/seo.ts');
const { PRODUCTS } = await import('../src/data.ts');
const { CATEGORY_CONTENT, STORE_CATEGORY_IDS } = await import('../src/lib/categoryContent.ts');
const {
  DELIVERY_STATUS_LABELS,
  REGIONAL_PAGES,
  REGION_PAGE_KEYS,
  evaluateCartForRegion
} = await import('../src/lib/regionalAvailability.ts');
const { DEFAULT_SHIPPING_RULES, isMockShippingEnabled } = await import('../server/shipping.ts');

const HOST = 'www.alzoal.sa';
const ORIGIN = `https://${HOST}`;
const TEMPLATE = '<!doctype html><html><head><title>Old</title><meta name="robots" content="old"><link rel="canonical" href="https://old.example/" /></head><body>ok</body></html>';
const LANG_PATHS = { en: (path) => path, ar: (path) => `/ar${path}` };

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

function tags(html, name) {
  return html.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) || [];
}

function canonical(html) {
  const link = tags(html, 'link').find((tag) => attr(tag, 'rel') === 'canonical');
  return link ? attr(link, 'href') : '';
}

function alternate(html, hreflang) {
  const link = tags(html, 'link').find((tag) => attr(tag, 'rel') === 'alternate' && attr(tag, 'hreflang') === hreflang);
  return link ? attr(link, 'href') : '';
}

function robots(html) {
  const meta = tags(html, 'meta').find((tag) => attr(tag, 'name') === 'robots');
  return meta ? attr(meta, 'content') : '';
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
  assert.ok(match, `missing JSON-LD script ${id}`);
  return JSON.parse(match[1]);
}

function allJsonLd(html) {
  return [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
    .map((match) => JSON.parse(match[1]));
}

test('regional pages return indexable bilingual metadata and keep one Al Hofuf business entity', async () => {
  const titles = new Set();
  for (const pageKey of REGION_PAGE_KEYS) {
    const page = REGIONAL_PAGES[Object.entries({ 'location-hofuf': 'al-hofuf', 'delivery-ahsa': 'al-ahsa', 'delivery-dammam': 'dammam' }).find(([key]) => key === pageKey)[1]];
    for (const lang of ['en', 'ar']) {
      const path = LANG_PATHS[lang](page.path);
      const { html, status } = await injectServerSEO(TEMPLATE, request(path));
      assert.equal(status, 200, `${path} status`);
      assert.match(robots(html), /^index, follow/, `${path} robots`);
      assert.equal(canonical(html), `${ORIGIN}${path}`, `${path} canonical`);
      assert.equal(alternate(html, 'en'), `${ORIGIN}${page.path}`);
      assert.equal(alternate(html, 'ar'), `${ORIGIN}/ar${page.path}`);
      assert.equal(alternate(html, 'x-default'), `${ORIGIN}${page.path}`);
      assert.equal(title(html), page.title[lang], `${path} title`);
      assert.equal(title(html).length <= 70 || lang === 'ar', true, `${path} title length`);
      titles.add(title(html));

      const website = jsonLd(html, 'schema-website');
      assert.equal(website['@type'], 'WebSite');
      assert.equal(website.url, ORIGIN);
      assert.equal(website.publisher['@id'], `${ORIGIN}/#organization`);

      const webPage = jsonLd(html, 'schema-webpage');
      assert.equal(webPage['@type'], 'WebPage');
      assert.equal(webPage.url, `${ORIGIN}${path}`);
      assert.equal(webPage.inLanguage, lang === 'ar' ? 'ar-SA' : 'en');
      if (page.hasPhysicalStore) {
        assert.equal(webPage.about['@type'], 'Store');
        assert.equal(webPage.about['@id'], `${ORIGIN}/#localbusiness`);
      } else {
        assert.equal(webPage.about['@type'], 'City');
        assert.equal(webPage.about.name, page.cityName[lang]);
        assert.equal(webPage.about['@id'], undefined);
      }

      const breadcrumb = jsonLd(html, 'schema-breadcrumb');
      const lastCrumb = breadcrumb.itemListElement.at(-1);
      assert.equal(lastCrumb.name, page.breadcrumb[lang]);
      assert.equal(lastCrumb.item, `${ORIGIN}${path}`);

      const businesses = allJsonLd(html).filter((item) => {
        const type = item['@type'];
        return Array.isArray(type) ? type.includes('LocalBusiness') : type === 'LocalBusiness';
      });
      assert.equal(businesses.length, 1, `${path} LocalBusiness count`);
      assert.equal(businesses[0].address.addressLocality, 'Al Hofuf');
    }
  }
  assert.equal(titles.size, REGION_PAGE_KEYS.length * 2, 'regional titles must be unique');
});

test('availability matrix matches catalog flags and does not promise unconfirmed delivery', () => {
  const flags = Object.fromEntries(PRODUCTS.map((product) => [product.category, product.deliveryType]));
  assert.equal(flags.coffee, 'LOCAL_ONLY');
  assert.equal(flags.bakery, 'LOCAL_ONLY');
  assert.equal(flags.market, 'NATIONWIDE');
  assert.equal(flags.fashion, 'NATIONWIDE');
  assert.equal(flags.thobes, 'NATIONWIDE');

  const hofuf = REGIONAL_PAGES['al-hofuf'];
  assert.equal(hofuf.hasPhysicalStore, true);
  assert.equal(hofuf.availability.coffee.status, 'confirmed');
  assert.equal(hofuf.availability.bakery.status, 'confirmed');
  for (const category of ['market', 'fashion', 'thobes']) {
    assert.equal(hofuf.availability[category].status, 'checkout');
  }

  for (const region of ['al-ahsa', 'dammam']) {
    const page = REGIONAL_PAGES[region];
    assert.equal(page.hasPhysicalStore, false);
    assert.equal(page.availability.coffee.status, 'not_eligible');
    assert.equal(page.availability.bakery.status, 'not_eligible');
    for (const category of STORE_CATEGORY_IDS) {
      assert.notEqual(page.availability[category].status, 'confirmed', `${region}/${category} must not be confirmed`);
      assert.notEqual(page.availability[category].status, 'checkout', `${region}/${category} must not be advertised as checkout-eligible`);
    }
  }

  assert.equal(REGIONAL_PAGES['al-ahsa'].availability.market.status, 'pending');
  assert.equal(REGIONAL_PAGES['al-ahsa'].availability.fashion.status, 'pending');
  assert.equal(REGIONAL_PAGES['al-ahsa'].availability.thobes.status, 'pending');
  assert.equal(REGIONAL_PAGES['dammam'].availability.fashion.status, 'pending');
  assert.equal(REGIONAL_PAGES['dammam'].availability.thobes.status, 'pending');
  assert.equal(REGIONAL_PAGES['dammam'].availability.market.status, 'pending');

  // Scenario checks: pickup, delivery eligibility and mixed carts.
  assert.equal(evaluateCartForRegion('al-hofuf', ['coffee', 'bakery']).status, 'confirmed');
  assert.equal(evaluateCartForRegion('al-hofuf', ['coffee', 'thobes']).status, 'confirmed');
  assert.equal(evaluateCartForRegion('al-ahsa', ['market', 'fashion']).status, 'pending');
  assert.equal(evaluateCartForRegion('dammam', ['fashion', 'thobes']).status, 'pending');
  const coffeeAndThobes = evaluateCartForRegion('dammam', ['coffee', 'thobes']);
  assert.equal(coffeeAndThobes.status, 'not_eligible');
  assert.deepEqual(coffeeAndThobes.blocked, ['coffee']);
  assert.deepEqual(coffeeAndThobes.pending, ['thobes']);
  assert.equal(evaluateCartForRegion('dammam', ['coffee', 'fashion']).status, 'not_eligible');
  assert.equal(evaluateCartForRegion('al-ahsa', ['coffee']).status, 'not_eligible');

  for (const status of ['confirmed', 'checkout', 'pending', 'not_eligible']) {
    assert.ok(DELIVERY_STATUS_LABELS[status].en && DELIVERY_STATUS_LABELS[status].ar);
  }
});

test('shipping rules keep Al Ahsa and Dammam delivery unconfirmed', () => {
  const activeRules = DEFAULT_SHIPPING_RULES.filter((rule) => rule.active);
  const hofufLocal = activeRules.find((rule) => rule.city === 'Hofuf' && rule.delivery_method === 'local_delivery');
  assert.ok(hofufLocal, 'Al Hofuf local delivery rule is required');
  assert.equal(hofufLocal.shipping_provider, 'local');

  for (const city of ['Al Ahsa', 'Dammam']) {
    const specificRule = activeRules.find((rule) => rule.city.toLowerCase() === city.toLowerCase());
    assert.equal(specificRule, undefined, `${city} must not have a confirmed city rule`);
  }

  const nationwide = activeRules.find((rule) => rule.city === '*' && rule.delivery_method === 'smsa');
  assert.ok(nationwide, 'nationwide fallback rule is required for audit context');
  assert.equal(nationwide.shipping_provider, 'smsa');
  assert.equal(isMockShippingEnabled(), false, 'SMSA must be unavailable in production and tests');
});

test('category and regional copy only names real catalog products', async () => {
  const productCategories = new Set(PRODUCTS.map((product) => product.category));
  for (const category of STORE_CATEGORY_IDS) {
    assert.ok(productCategories.has(category), `missing product category ${category}`);
    assert.ok(CATEGORY_CONTENT[category].title.en && CATEGORY_CONTENT[category].title.ar);
    assert.ok(CATEGORY_CONTENT[category].description.en && CATEGORY_CONTENT[category].description.ar);
  }
  const publicCopy = JSON.stringify({ CATEGORY_CONTENT, REGIONAL_PAGES: REGIONAL_PAGES });
  assert.doesNotMatch(publicCopy, /homeware|sandstone|ghutra|bisht|zari|Al-Ula/i);
  assert.doesNotMatch(publicCopy, /ZOAL Dammam branch|ZOAL Al Ahsa branch|فرع زول في الدمام|فرع زول في الأحساء/i);

  const faqCopy = await readFile(new URL('../src/data/faqData.ts', import.meta.url), 'utf8');
  const enCopy = await readFile(new URL('../src/locales/en.json', import.meta.url), 'utf8');
  const arCopy = await readFile(new URL('../src/locales/ar.json', import.meta.url), 'utf8');
  const visibleCopy = [faqCopy, enCopy, arCopy].join('\n');
  assert.doesNotMatch(visibleCopy, /Al Hofuf and Dammam locations|فروعنا بالهفوف والدمام/i);
  assert.doesNotMatch(visibleCopy, /Guaranteed within 5 hours|خلال 5 ساعات داخل الدمام|priority courier shipping to all major cities|جميع المدن الرئيسية/i);
  assert.doesNotMatch(visibleCopy, /فرع الدمام الرئيسي|Dammam branch|Dammam locations/i);
});

test('public product data does not publish seeded ratings or reviews', async () => {
  for (const product of PRODUCTS) {
    assert.equal(product.rating, 0, `${product.id} must not publish a seeded rating`);
    assert.equal(product.reviews.length, 0, `${product.id} must not publish seeded reviews`);
  }
  const dataSource = await readFile(new URL('../src/data.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(dataSource, /Hisham A\.|Sara Al-Khobar|Fatma Al-Nile|Norah Branch B|Al-Anoud Al Saud/i);
  assert.doesNotMatch(dataSource, /rating: [1-5]\.?\d*,/);
});
