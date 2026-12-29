import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  getLanguageFromPath,
  legacyLanguageRedirect,
  localizedPath,
  stripLanguagePrefix
} from '../src/lib/languageUrls.ts';

// Keep SEO tests offline: the static catalog and default branding are enough.
process.env.DATABASE_URL = '';
process.env.SUPABASE_URL = '';
process.env.NEXT_PUBLIC_SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.supabase_service_role = '';
const { injectServerSEO } = await import('../backend/seo.ts');
const { serveSitemapXml } = await import('../backend/security.ts');
const { ZOAL_SOCIAL_PROFILES } = await import('../src/constants.ts');
const { PRODUCTS, ARTICLES } = await import('../src/data.ts');

const HOST = 'www.alzoal.sa';
const ORIGIN = `https://${HOST}`;
const TEMPLATE = '<!doctype html><html><head><title>Old</title><meta name="robots" content="old"><link rel="canonical" href="https://old.example/" /><link rel="alternate" hreflang="ar" href="https://old.example/ar" /></head><body>ok</body></html>';

function request(path, query = {}, host = HOST) {
  return {
    path,
    query,
    get(name) {
      return String(name).toLowerCase() === 'host' ? host : undefined;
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

function alternates(html) {
  return tags(html, 'link').filter((tag) => attr(tag, 'rel') === 'alternate');
}

function alternate(html, hreflang) {
  const link = alternates(html).find((tag) => attr(tag, 'hreflang') === hreflang);
  return link ? attr(link, 'href') : '';
}

function robots(html) {
  const meta = tags(html, 'meta').find((tag) => attr(tag, 'name') === 'robots');
  return meta ? attr(meta, 'content') : '';
}

function title(html) {
  const raw = /<title>([\s\S]*?)<\/title>/i.exec(html)?.[1] || '';
  return raw.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

function jsonLd(html, id) {
  const match = new RegExp(`<script\\b[^>]*\\bid=["']${id}["'][^>]*>([\\s\\S]*?)<\\/script>`, 'i').exec(html);
  assert.ok(match, `missing JSON-LD script ${id}`);
  return JSON.parse(match[1]);
}

async function sitemapXml() {
  const headers = {};
  let body = '';
  const res = {
    header(name, value) { headers[name] = value; return this; },
    send(value) { body = value; return this; }
  };
  await serveSitemapXml({ headers: { host: HOST, 'x-forwarded-proto': 'https' } }, res);
  assert.match(headers['Content-Type'] || '', /application\/xml/);
  assert.match(headers['Cache-Control'] || '', /max-age=3600/);
  return body;
}

test('stripLanguagePrefix removes only the /ar path prefix', () => {
  assert.equal(stripLanguagePrefix('/ar'), '/');
  assert.equal(stripLanguagePrefix('/ar/'), '/');
  assert.equal(stripLanguagePrefix('/ar/store'), '/store');
  assert.equal(stripLanguagePrefix('/store'), '/store');
  assert.equal(stripLanguagePrefix('/arabic'), '/arabic');
  assert.equal(stripLanguagePrefix(''), '/');
});

test('getLanguageFromPath detects Arabic paths only on /ar boundaries', () => {
  assert.equal(getLanguageFromPath('/ar'), 'ar');
  assert.equal(getLanguageFromPath('/ar/blog/art1'), 'ar');
  assert.equal(getLanguageFromPath('/arctic'), 'en');
  assert.equal(getLanguageFromPath('/store'), 'en');
});

test('localizedPath builds clean English and /ar URLs and is idempotent', () => {
  assert.equal(localizedPath('/about', 'en'), '/about');
  assert.equal(localizedPath('/about', 'ar'), '/ar/about');
  assert.equal(localizedPath('/ar/about', 'en'), '/about');
  assert.equal(localizedPath('/ar/about', 'ar'), '/ar/about');
  assert.equal(localizedPath('/', 'ar'), '/ar');
  assert.equal(localizedPath('/', 'en'), '/');
  assert.equal(localizedPath('/store?product=c1#top', 'ar'), '/ar/store?product=c1#top');
  assert.equal(localizedPath('/ar/store?product=c1#top', 'en'), '/store?product=c1#top');
});

test('legacyLanguageRedirect converts ?lang= URLs to path URLs', () => {
  assert.equal(legacyLanguageRedirect('/store', 'lang=ar'), '/ar/store');
  assert.equal(legacyLanguageRedirect('/store', 'lang=en'), '/store');
  assert.equal(legacyLanguageRedirect('/ar/store', 'lang=en'), '/store');
  assert.equal(legacyLanguageRedirect('/ar', 'lang=en'), '/');
  assert.equal(legacyLanguageRedirect('/', 'lang=ar'), '/ar');
  assert.equal(legacyLanguageRedirect('/store', 'lang=AR'), '/ar/store');
  assert.equal(
    legacyLanguageRedirect('/store', 'lang=ar&product=c1&utm_source=test'),
    '/ar/store?product=c1&utm_source=test'
  );
  assert.equal(legacyLanguageRedirect('/store', 'product=c1'), null);
  assert.equal(legacyLanguageRedirect('/store', ''), null);
});

test('English and Arabic pages get matching hreflang alternates', async () => {
  for (const [path, query, en, ar] of [
    ['/about', {}, `${ORIGIN}/about`, `${ORIGIN}/ar/about`],
    ['/ar/about', {}, `${ORIGIN}/about`, `${ORIGIN}/ar/about`],
    ['/store', { category: 'coffee' }, `${ORIGIN}/store?category=coffee`, `${ORIGIN}/ar/store?category=coffee`],
    ['/ar/store', { category: 'coffee' }, `${ORIGIN}/store?category=coffee`, `${ORIGIN}/ar/store?category=coffee`],
    ['/store', { collection: 'Sudan Bakery Heritage' }, `${ORIGIN}/store?collection=Sudan%20Bakery%20Heritage`, `${ORIGIN}/ar/store?collection=Sudan%20Bakery%20Heritage`]
  ]) {
    const { html, status } = await injectServerSEO(TEMPLATE, request(path, query));
    assert.equal(status, 200);
    assert.equal(canonical(html), path.startsWith('/ar') ? ar : en, `${path} canonical`);
    assert.equal(alternate(html, 'en'), en, `${path} en`);
    assert.equal(alternate(html, 'ar'), ar, `${path} ar`);
    assert.equal(alternate(html, 'x-default'), en, `${path} x-default`);
    assert.equal(tags(html, 'link').filter((tag) => attr(tag, 'rel') === 'canonical').length, 1, `${path} canonical count`);
    assert.equal(alternates(html).filter((tag) => attr(tag, 'hreflang') === 'x-default').length, 1, `${path} x-default count`);
  }
});

test('legacy article query URLs point canonicals and alternates at the slug URL', async () => {
  const en = await injectServerSEO(TEMPLATE, request('/blog', { post: 'art1' }));
  assert.equal(canonical(en.html), `${ORIGIN}/blog/art1`);
  assert.equal(alternate(en.html, 'en'), `${ORIGIN}/blog/art1`);
  assert.equal(alternate(en.html, 'ar'), `${ORIGIN}/ar/blog/art1`);
  assert.equal(alternate(en.html, 'x-default'), `${ORIGIN}/blog/art1`);

  const ar = await injectServerSEO(TEMPLATE, request('/ar/blog', { post: 'art1' }));
  assert.equal(canonical(ar.html), `${ORIGIN}/ar/blog/art1`);
  assert.equal(alternate(ar.html, 'en'), `${ORIGIN}/blog/art1`);
  assert.equal(alternate(ar.html, 'ar'), `${ORIGIN}/ar/blog/art1`);
  assert.equal(alternate(ar.html, 'x-default'), `${ORIGIN}/blog/art1`);
  const htmlTag = tags(ar.html, 'html')[0] || '';
  assert.match(htmlTag, /\blang=["']ar["']/i);
  assert.match(htmlTag, /\bdir=["']rtl["']/i);
});

test('private pages keep noindex and omit language alternates', async () => {
  const { html, status } = await injectServerSEO(TEMPLATE, request('/ar/cart'));
  assert.equal(status, 200);
  assert.equal(robots(html), 'noindex, nofollow');
  assert.equal(canonical(html), `${ORIGIN}/ar/cart`);
  assert.equal(alternates(html).length, 0);
});

test('missing pages return 404 with no canonical or alternates', async () => {
  const { html, status } = await injectServerSEO(TEMPLATE, request('/ar/store', { product: 'missing-product' }));
  assert.equal(status, 404);
  assert.equal(robots(html), 'noindex, nofollow');
  assert.equal(canonical(html), '');
  assert.equal(alternates(html).length, 0);
});

test('home and contact titles name Al Hofuf in English and Arabic', async () => {
  const home = await injectServerSEO(TEMPLATE, request('/'));
  const contact = await injectServerSEO(TEMPLATE, request('/contact'));
  assert.match(title(home.html), /Al Hofuf/);
  assert.match(title(contact.html), /Contact ZOAL Al Hofuf/);

  const homeAr = await injectServerSEO(TEMPLATE, request('/ar'));
  const contactAr = await injectServerSEO(TEMPLATE, request('/ar/contact'));
  assert.match(title(homeAr.html), /الهفوف/);
  assert.match(title(contactAr.html), /الهفوف/);
});

test('LocalBusiness schema lists Al Hofuf details, category subtypes and opening hours', async () => {
  const { html } = await injectServerSEO(TEMPLATE, request('/'));
  const business = jsonLd(html, 'schema-localbusiness');
  assert.ok(Array.isArray(business['@type']));
  for (const type of ['LocalBusiness', 'CoffeeShop', 'Bakery', 'GroceryStore', 'ClothingStore']) {
    assert.ok(business['@type'].includes(type), `missing schema type ${type}`);
  }
  assert.equal(business.address.addressLocality, 'Al Hofuf');
  assert.equal(business.address.postalCode, '36361');
  assert.equal(business.address.addressCountry, 'SA');
  assert.equal(business.geo.latitude, 25.367976);
  assert.equal(business.geo.longitude, 49.573064);
  assert.equal(business.url, ORIGIN);
  for (const profile of ZOAL_SOCIAL_PROFILES) {
    assert.ok(business.sameAs.includes(profile), `missing sameAs profile ${profile}`);
  }
  assert.equal(business.openingHoursSpecification.length, 1);
  const hours = business.openingHoursSpecification[0];
  assert.equal(hours['@type'], 'OpeningHoursSpecification');
  assert.deepEqual(hours.dayOfWeek, ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
  assert.equal(hours.opens, '08:00');
  assert.equal(hours.closes, '00:00');
});

test('unknown paths return 404 with noindex and no canonical', async () => {
  const { html, status } = await injectServerSEO(TEMPLATE, request('/this-page-does-not-exist'));
  assert.equal(status, 404);
  assert.equal(robots(html), 'noindex, nofollow');
  assert.equal(canonical(html), '');
  assert.equal(alternates(html).length, 0);
  assert.match(title(html), /Page Not Found/);
});

test('product and category store URLs keep one canonical store URL', async () => {
  const productPath = await injectServerSEO(TEMPLATE, request('/product/c1'));
  assert.equal(productPath.status, 200);
  assert.equal(canonical(productPath.html), `${ORIGIN}/store?product=c1`);
  // A zero-price product is noindex, so it gets no language alternates.
  assert.equal(alternates(productPath.html).length, 0);
  const product = jsonLd(productPath.html, 'schema-product');
  assert.equal(product.url, `${ORIGIN}/store?product=c1`);
  assert.equal(product.aggregateRating, undefined);

  const categoryPath = await injectServerSEO(TEMPLATE, request('/ar/category/coffee'));
  assert.equal(categoryPath.status, 200);
  assert.equal(canonical(categoryPath.html), `${ORIGIN}/ar/store?category=coffee`);
  assert.equal(alternate(categoryPath.html, 'en'), `${ORIGIN}/store?category=coffee`);
  assert.match(title(categoryPath.html), /الهفوف/);
});

test('product schema omits offers for a zero price and seeded ratings', async () => {
  const { html } = await injectServerSEO(TEMPLATE, request('/store', { product: 'c1' }));
  const product = jsonLd(html, 'schema-product');
  assert.equal(product.offers, undefined);
  assert.equal(product.aggregateRating, undefined);
  assert.equal(product.reviewCount, undefined);
  assert.equal(robots(html), 'noindex, nofollow');
});

test('preview hosts and admin routes never leak into canonical URLs', async () => {
  const preview = await injectServerSEO(TEMPLATE, request('/ar/store', { category: 'coffee' }, 'preview-123.vercel.app'));
  assert.equal(canonical(preview.html), `${ORIGIN}/ar/store?category=coffee`);
  assert.equal(alternate(preview.html, 'en'), `${ORIGIN}/store?category=coffee`);
  assert.ok(!preview.html.includes('preview-123.vercel.app'));
  const admin = await injectServerSEO(TEMPLATE, request('/admin'));
  assert.equal(robots(admin.html), 'noindex, nofollow');
  assert.equal(canonical(admin.html), '');
  assert.equal(alternates(admin.html).length, 0);
});

test('sitemap lists only indexable public pages in English and Arabic', async () => {
  const xml = await sitemapXml();
  // Static seeded products have 0.00 SAR prices, so they must stay out offline.
  for (const product of PRODUCTS) {
    for (const path of [`/store?product=${encodeURIComponent(product.id)}`, `/ar/store?product=${encodeURIComponent(product.id)}`]) {
      assert.ok(!xml.includes(`<loc>${ORIGIN}${path.replace(/&/g, '&amp;')}</loc>`), `zero-price product URL in sitemap: ${path}`);
    }
  }
  for (const article of ARTICLES) {
    for (const path of [`/blog/${encodeURIComponent(article.id)}`, `/ar/blog/${encodeURIComponent(article.id)}`]) {
      assert.ok(xml.includes(`<loc>${ORIGIN}${path}</loc>`), `missing article URL ${path}`);
    }
  }
  for (const category of ['coffee', 'bakery', 'market', 'fashion', 'thobes']) {
    for (const path of [`/store?category=${category}`, `/ar/store?category=${category}`]) {
      assert.ok(xml.includes(`<loc>${ORIGIN}${path}</loc>`), `missing category URL ${path}`);
    }
  }
  for (const regionPath of ['/locations/al-hofuf', '/delivery/al-ahsa', '/delivery/dammam']) {
    for (const path of [regionPath, `/ar${regionPath}`]) {
      assert.ok(xml.includes(`<loc>${ORIGIN}${path}</loc>`), `missing regional URL ${path}`);
    }
  }
  for (const privatePath of ['/admin', '/checkout', '/cart', '/login', '/track-order']) {
    assert.ok(!xml.includes(`${ORIGIN}${privatePath}<`), `private URL in sitemap: ${privatePath}`);
  }
  assert.doesNotMatch(xml, /<lastmod>/);

  const staticSitemap = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
  const locations = (value) => [...value.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert.deepEqual(locations(staticSitemap), locations(xml), 'offline dynamic sitemap should match committed static sitemap');
});

test('live sitemap uses NEXT_PUBLIC_SUPABASE_URL when SUPABASE_URL is unset', async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalPublicUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  let requestedUrl = '';
  try {
    process.env.SUPABASE_URL = '';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://zoal-test.supabase.co/';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-service-key';
    globalThis.fetch = async (url, options) => {
      requestedUrl = String(url);
      assert.equal(options.headers.apikey, 'test-only-service-key');
      assert.equal(options.headers.Authorization, 'Bearer test-only-service-key');
      return { ok: true, json: async () => [] };
    };
    const xml = await sitemapXml();
    assert.match(requestedUrl, /^https:\/\/zoal-test\.supabase\.co\/rest\/v1\/zoal_supabase_products\?/);
    assert.doesNotMatch(xml, /product=/);
  } finally {
    globalThis.fetch = originalFetch;
    process.env.SUPABASE_URL = originalUrl || '';
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalPublicUrl || '';
    process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey || '';
  }
});

test('live sitemap falls back to eligible static products when Supabase returns non-2xx', async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalPublicUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    process.env.SUPABASE_URL = 'https://zoal-test.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_URL = '';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-service-key';
    globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => [] });
    const xml = await sitemapXml();
    assert.ok(xml.includes(`<loc>${ORIGIN}/</loc>`));
    for (const product of PRODUCTS) {
      if (Number(product.price) <= 0) {
        assert.ok(!xml.includes(`product=${encodeURIComponent(product.id)}`));
      }
    }
  } finally {
    globalThis.fetch = originalFetch;
    process.env.SUPABASE_URL = originalUrl || '';
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalPublicUrl || '';
    process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey || '';
  }
});

test('live sitemap includes only public products with verified price and approved media', async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalPublicUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    process.env.SUPABASE_URL = 'https://zoal-test.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_URL = '';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-service-key';
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => [
        { id: 'row-public', friendly_id: 'eligible-live', is_active: true, price: 45, data: { status: 'Published', is_active: true, price: 45, images: ['https://cdn.example/approved.webp'], review_status: 'approved', image_url_state: 'approved' } },
        { id: 'row-draft', friendly_id: 'draft-live', is_active: false, price: 45, data: { status: 'Draft', price: 45, images: ['https://cdn.example/draft.webp'], review_status: 'approved', image_url_state: 'approved' } },
        { id: 'row-zero', friendly_id: 'zero-live', is_active: true, price: 0, data: { status: 'Published', is_active: true, price: 0, images: ['https://cdn.example/zero.webp'], review_status: 'approved', image_url_state: 'approved' } },
        { id: 'row-pending', friendly_id: 'pending-live', is_active: true, price: 45, data: { status: 'Published', is_active: true, price: 45, images: ['https://cdn.example/pending.webp'], review_status: 'pending', image_url_state: 'pending' } }
      ]
    });
    const xml = await sitemapXml();
    assert.ok(xml.includes(`<loc>${ORIGIN}/store?product=eligible-live</loc>`));
    assert.ok(xml.includes(`<loc>${ORIGIN}/ar/store?product=eligible-live</loc>`));
    assert.ok(!xml.includes('draft-live'));
    assert.ok(!xml.includes('zero-live'));
    assert.ok(!xml.includes('pending-live'));
  } finally {
    globalThis.fetch = originalFetch;
    process.env.SUPABASE_URL = originalUrl || '';
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalPublicUrl || '';
    process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey || '';
  }
});
