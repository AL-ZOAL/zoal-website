import { Pool } from 'pg';
import { PRODUCTS, ARTICLES } from '../src/data.ts';
import { ZOAL_BRANCH, ZOAL_BRANCHES, ZOAL_BRAND, ZOAL_SOCIAL_PROFILES } from '../src/constants.ts';
import { friendlyToUUID } from '../src/lib/uuidMapper.ts';
import { getLanguageFromPath, localizedPath, stripLanguagePrefix } from '../src/lib/languageUrls.ts';
import { CATEGORY_CONTENT } from '../src/lib/categoryContent.ts';
import { buildCatalogSeo } from '../src/lib/catalogSeo.ts';
import { isHiddenUntilReviewGroup, isSplitSourceGroup } from '../src/lib/catalogReview.ts';
import { getRegionPageByPath } from '../src/lib/regionalAvailability.ts';
import { pgSslOptions } from './pg_tls.ts';

// Rendered SEO output is cached per host, path and query for a short time.
// A TTL keeps price and stock data in product schema fresh; a size cap bounds memory.
const SEO_CACHE_TTL_MS = 60_000;
const SEO_CACHE_MAX_ENTRIES = 500;
const seoCache = new Map<string, { value: any; at: number }>();

function readSeoCache(key: string): any | null {
  const entry = seoCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > SEO_CACHE_TTL_MS) {
    seoCache.delete(key);
    return null;
  }
  return entry.value;
}

function writeSeoCache(key: string, value: any): void {
  seoCache.delete(key);
  seoCache.set(key, { value, at: Date.now() });
  if (seoCache.size > SEO_CACHE_MAX_ENTRIES) {
    const oldest = seoCache.keys().next().value;
    if (oldest !== undefined) seoCache.delete(oldest);
  }
}

function buildSeoCacheKey(pathUrl: string, query: Record<string, any>, host: string): string {
  const params = new URLSearchParams();
  for (const key of Object.keys(query || {}).sort()) {
    const value = query[key];
    if (value !== undefined && value !== null) params.append(key, String(value));
  }
  const search = params.toString();
  return `${host}|${pathUrl}${search ? `?${search}` : ''}`;
}

function trimDescription(value: unknown, max = 165): string {
  const clean = String(value ?? '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

import { BRANDING } from '../src/constants.ts';
import { resolveBrandingLogo, resolveBrandingFavicon, resolveSocialImage } from '../src/lib/branding.ts';

const DEFAULT_BRANDING_LOGO = BRANDING.LOGO;
const DEFAULT_BRANDING_FAVICON = BRANDING.FAVICON;
const DEFAULT_SOCIAL_IMAGE = BRANDING.SOCIAL_IMAGE;

// Branding and catalog data change rarely. A short TTL keeps crawl responses fast
// without serving stale prices for long.
const SEO_DATA_TTL_MS = 60_000;
// After the TTL the old value is still served while a refresh runs in the background,
// so a cache miss never blocks a page render.
const SEO_STALE_TTL_MS = 5 * 60_000;
const SEO_QUERY_TIMEOUT_MS = 5000;

type LookupState = 'found' | 'not_found' | 'unavailable';
interface LookupResult {
  value: any | null;
  state: LookupState;
}
interface CachedLookup {
  value: any | null;
  state: 'found' | 'not_found';
  at: number;
}

let brandingCache: { value: any; at: number } | null = null;
const productCache = new Map<string, CachedLookup>();
const productInFlight = new Map<string, Promise<LookupResult>>();
const blogCache = new Map<string, CachedLookup>();
const blogInFlight = new Map<string, Promise<LookupResult>>();
let brandingInFlight: Promise<any> | null = null;

// One shared pool. Opening a new client per crawl request cost 2-3s in TLS and
// authentication; the pool pays that cost once, at startup.
let seoPool: Pool | null = null;
function getSeoPool(): Pool | null {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    return null;
  }
  if (!seoPool) {
    seoPool = new Pool({
      connectionString,
      ssl: pgSslOptions(),
      max: 4,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: SEO_QUERY_TIMEOUT_MS,
      query_timeout: SEO_QUERY_TIMEOUT_MS,
      keepAlive: true
    });
    seoPool.on('error', (err: any) => {
      console.warn('⚠️ Server SEO: Idle database connection error:', err.message || err);
    });
  }
  return seoPool;
}

// Open the database connection before the first page request arrives.
export async function warmSeoData(): Promise<void> {
  const pool = getSeoPool();
  await Promise.allSettled([
    getBrandingSettings(),
    pool ? pool.query('SELECT 1') : Promise.resolve()
  ]);
}

// Helper to query branding settings
async function getBrandingSettings(): Promise<any> {
  if (brandingCache) {
    const age = Date.now() - brandingCache.at;
    if (age < SEO_DATA_TTL_MS) {
      return brandingCache.value;
    }
    // Serve the cached copy and refresh it in the background.
    if (age < SEO_STALE_TTL_MS) {
      void fetchBrandingSettings().catch(() => {});
      return brandingCache.value;
    }
  }
  return fetchBrandingSettings();
}

function fetchBrandingSettings(): Promise<any> {
  if (brandingInFlight) {
    return brandingInFlight;
  }
  brandingInFlight = readBrandingSettings().finally(() => {
    brandingInFlight = null;
  });
  return brandingInFlight;
}

async function readBrandingSettings(): Promise<any> {
  const pool = getSeoPool();
  const defaultSettings = {
    businessName: 'AL ZOAL Enterprise',
    businessLogo: DEFAULT_BRANDING_LOGO,
    favicon: DEFAULT_BRANDING_FAVICON,
    address: 'Abu Bakr As Siddiq Rd, Almuallimeen, Al Hofuf 36361, Saudi Arabia',
    email: 'alzoal3003@gmail.com',
    phone: '+966 56 769 9315',
    instagram: '',
    twitter: '',
    website: ''
  };

  if (!pool) {
    return defaultSettings;
  }

  try {
    const result = await pool.query('SELECT * FROM branding_settings WHERE id = 1 LIMIT 1');
    if (result.rows.length > 0) {
      const row = result.rows[0];
      const resolved = {
        businessName: row.business_name || defaultSettings.businessName,
        businessLogo: resolveBrandingLogo(row.business_logo),
        favicon: resolveBrandingFavicon(row.favicon),
        address: row.address || defaultSettings.address,
        email: row.email || defaultSettings.email,
        phone: row.phone || defaultSettings.phone,
        instagram: row.instagram || defaultSettings.instagram,
        twitter: row.twitter || defaultSettings.twitter,
        website: row.website || defaultSettings.website
      };
      brandingCache = { value: resolved, at: Date.now() };
      return resolved;
    }
  } catch (err: any) {
    console.warn('⚠️ Server SEO: Error fetching branding settings, using defaults:', err.message || err);
  }

  return defaultSettings;
}

function safeFriendlyToUUID(id: string): string {
  try {
    return friendlyToUUID(id);
  } catch {
    return id;
  }
}

function staticProduct(id: string): any | null {
  return PRODUCTS.find(p => p.id === id || safeFriendlyToUUID(p.id) === id) || null;
}

// One row instead of the whole catalog: the old full-table read parsed every
// product on each cold request. A database error is reported as unavailable,
// not as a missing product, so a short outage never becomes a 404.
async function readProduct(id: string): Promise<LookupResult> {
  const fallback = staticProduct(id);
  const pool = getSeoPool();
  if (!pool) {
    return fallback
      ? { value: fallback, state: 'found' }
      : { value: null, state: 'not_found' };
  }
  const uuid = safeFriendlyToUUID(id);
  try {
    const result = await pool.query(
      `SELECT data FROM zoal_supabase_products
       WHERE friendly_id = $1 OR id::text = $1 OR data->>'id' = $1 OR id::text = $2
       LIMIT 1`,
      [id, uuid]
    );
    if (result.rows.length > 0) {
      let data = result.rows[0].data;
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch (e) {}
      }
      if (data) {
        return { value: data, state: 'found' };
      }
    }
    return fallback
      ? { value: fallback, state: 'found' }
      : { value: null, state: 'not_found' };
  } catch (err: any) {
    console.warn('⚠️ Server SEO: Error fetching product from DB:', err.message || err);
    return fallback
      ? { value: fallback, state: 'found' }
      : { value: null, state: 'unavailable' };
  }
}

// Product metadata is cached per id, and a stale copy is served while it refreshes.
// Temporary failures are not cached so the next request can try again.
async function getProduct(id: string): Promise<LookupResult> {
  if (!id) {
    return { value: null, state: 'not_found' };
  }
  const cached = productCache.get(id);
  if (cached) {
    const age = Date.now() - cached.at;
    if (age < SEO_DATA_TTL_MS) {
      return { value: cached.value, state: cached.state };
    }
    if (age < SEO_STALE_TTL_MS) {
      void refreshProduct(id);
      return { value: cached.value, state: cached.state };
    }
  }
  return refreshProduct(id);
}

function refreshProduct(id: string): Promise<LookupResult> {
  const pending = productInFlight.get(id);
  if (pending) {
    return pending;
  }
  const request = readProduct(id)
    .then((result) => {
      if (result.state !== 'unavailable') {
        productCache.set(id, { value: result.value, state: result.state, at: Date.now() });
      }
      return result;
    })
    .finally(() => {
      productInFlight.delete(id);
    });
  productInFlight.set(id, request);
  return request;
}

function staticBlogArticle(id: string): any | null {
  return ARTICLES.find((article) => article.id === id || (article as any).slug === id) || null;
}

async function readBlogArticle(id: string): Promise<LookupResult> {
  const fallback = staticBlogArticle(id);
  const pool = getSeoPool();
  if (!pool) {
    return fallback
      ? { value: fallback, state: 'found' }
      : { value: null, state: 'not_found' };
  }
  try {
    const result = await pool.query(
      `SELECT p.*, a.name AS author_name, a.name_ar AS author_name_ar
       FROM zoal_blog_posts p
       LEFT JOIN zoal_blog_authors a ON a.id = p.author_id
       WHERE p.status = 'published' AND p.deleted_at IS NULL
         AND (p.id::text = $1 OR p.slug = $1)
       LIMIT 1`,
      [id]
    );
    if (result.rows.length > 0) {
      return { value: result.rows[0], state: 'found' };
    }
    return fallback
      ? { value: fallback, state: 'found' }
      : { value: null, state: 'not_found' };
  } catch (err: any) {
    console.warn('⚠️ Server SEO: Error fetching blog article from DB:', err.message || err);
    return fallback
      ? { value: fallback, state: 'found' }
      : { value: null, state: 'unavailable' };
  }
}

async function getBlogArticle(id: string): Promise<LookupResult> {
  if (!id) {
    return { value: null, state: 'not_found' };
  }
  const cached = blogCache.get(id);
  if (cached) {
    const age = Date.now() - cached.at;
    if (age < SEO_DATA_TTL_MS) {
      return { value: cached.value, state: cached.state };
    }
    if (age < SEO_STALE_TTL_MS) {
      void refreshBlogArticle(id);
      return { value: cached.value, state: cached.state };
    }
  }
  return refreshBlogArticle(id);
}

function refreshBlogArticle(id: string): Promise<LookupResult> {
  const pending = blogInFlight.get(id);
  if (pending) {
    return pending;
  }
  const request = readBlogArticle(id)
    .then((result) => {
      if (result.state !== 'unavailable') {
        blogCache.set(id, { value: result.value, state: result.state, at: Date.now() });
      }
      return result;
    })
    .finally(() => {
      blogInFlight.delete(id);
    });
  blogInFlight.set(id, request);
  return request;
}

// Structured category info map for rich automatic meta tags
const CATEGORY_SEO_INFO: Record<string, { title: string; desc: string; keywords: string }> = {
  coffee: {
    title: 'Specialty Coffee in Al Hofuf | ZOAL Coffee House',
    desc: 'Enjoy specialty Arabica coffee in Al Hofuf: Royal Saffron Gold Latte, cold brew, Taif rose saffron tea and fresh café drinks at the ZOAL flagship lounge.',
    keywords: 'specialty coffee Al Hofuf, coffee shop Al Hofuf, saffron latte, cold brew, ZOAL'
  },
  bakery: {
    title: 'Sudanese Bakery & Snacks in Al Hofuf | ZOAL',
    desc: 'Fresh Sudanese bakery in Al Hofuf: traditional Hoboz bread, saffron Ghoriba biscuits and spiced Sambuxas baked daily at the ZOAL flagship lounge.',
    keywords: 'Sudanese bakery Al Hofuf, bakery Al Hofuf, Hoboz bread, Ghoriba, Sambuxa, ZOAL'
  },
  market: {
    title: 'Grocery & Sudanese Market in Al Hofuf | ZOAL',
    desc: 'Shop Sudanese grocery essentials in Al Hofuf: Kordofan hibiscus (Karkadeh), raw Hashab gum Arabic and traditional pantry products at ZOAL.',
    keywords: 'grocery store Al Hofuf, Sudanese products Al Hofuf, Karkadeh, gum Arabic, ZOAL'
  },
  fashion: {
    title: 'Abayas & Sudanese Fashion in Al Hofuf | ZOAL',
    desc: 'Discover women’s fashion in Al Hofuf: imported Sudanese Toob dresses, embroidered silk abayas and accessories selected at the ZOAL flagship lounge.',
    keywords: 'abayas Al Hofuf, Sudanese thobe, women fashion Al Hofuf, silk abaya, ZOAL'
  },
  thobes: {
    title: 'Sudanese Thobes & Men\'s Wear in Al Hofuf | ZOAL',
    desc: 'Shop Sudanese thobes and men’s traditional wear in Al Hofuf: white thobes, ghutras and modern heritage tailoring at the ZOAL flagship lounge.',
    keywords: 'Sudanese thobes Al Hofuf, men traditional wear Al Hofuf, white thobe, ghutra, ZOAL'
  }
};

// Collection info map (active brand alignments)
const COLLECTION_SEO_INFO: Record<string, { title: string; desc: string; keywords: string }> = {
  'ZOAL Specialty Roasters': {
    title: 'ZOAL Specialty Roasters Collection | Luxury Single-Origins',
    desc: 'Acquire ultra-premium single-origin coffees and bespoke gold-seal signature coffee blends roasted precisely in Al Hofuf.',
    keywords: 'zoal roasters, premium single origin, saudi arabica beans, luxury coffee blends'
  },
  'Sudan Bakery Heritage': {
    title: 'Sudan Bakery Heritage | Time-Honored Fermentation & Breads',
    desc: 'Savor traditional wood-fired pocket flatbreads and ghee butter cookies baked with centuries-old Sudanese culture starters.',
    keywords: 'traditional sourdough, organic giza flour, sudanese biscuits, stone deck ovens'
  },
  'Kordofan Organic Co.': {
    title: 'Kordofan Organic Co. | Raw Botanical & Acacia Selections',
    desc: 'Meticulously sourced, sun-dried Karkadeh hibiscus blossoms and premium pharmaceutical grade Gum Arabic Acacia Senegal elixirs.',
    keywords: 'kordofan botanicals, organic hibiscus, natural acacia nodules, digest health'
  },
  'Artisan Sudanese Weaves': {
    title: 'Artisan Sudanese Weaves | Signature Gold Silk & Cottons',
    desc: 'Indulge in imported women’s Toob garments handwoven by master Sudanese weavers, pairing fine long-staple cotton with genuine gold threads.',
    keywords: 'handwoven toob, ksa formal dresses, metallic silk threads, couture drapes'
  }
};

// Arabic copy for the public static routes. It mirrors the client SEO map so a
// server-rendered page and a client navigation show the same metadata.
const ARABIC_STATIC_SEO: Record<string, { title: string; description: string }> = {
  '/': {
    title: 'ZOAL | زول الهفوف | قهوة مختصة ومخبوزات وثياب وأزياء',
    description: 'زر زول في الهفوف للقهوة المختصة والمخبوزات الطازجة والثياب السودانية والعبايات والأزياء والبقالة. تعرّف على موقع الفرع وأوقات العمل والاتجاهات.'
  },
  '/store': {
    title: 'تسوق جميع المجموعات | متجر زول بالهفوف',
    description: 'تسوق من زول الثياب والعبايات والقهوة المختصة والمخبوزات ومنتجات السوق السوداني. تابع الفئات والأسعار والتوفر مباشرة بالريال السعودي.'
  },
  '/portfolio': {
    title: 'المعرض والمجموعات | زول',
    description: 'شاهد معرض زول: تطريز بخيوط الذهب، الثياب السودانية، العبايات الحريرية، ومجموعات مصوّرة في صالتنا الرئيسية بالهفوف.'
  },
  '/about': {
    title: 'قصتنا وإرثنا | زول',
    description: 'تعرّف على كيف يجمع زول الخياطة السودانية مع القهوة المختصة والمخبوزات ومنتجات السوق تحت بيت سعودي واحد في الهفوف.'
  },
  '/branches': {
    title: 'فروعنا ومواقع المتاجر | زول',
    description: 'اعرف فروع زول وأوقات العمل وأرقام الهاتف والاتجاهات. زرنا في الهفوف للقياسات وتذوّق القهوة وأحدث الإصدارات.'
  },
  '/blog': {
    title: 'المدونة: القهوة والحرفة والإرث | زول',
    description: 'اقرأ قصص زول عن تقاليد القهوة بالزعفران، وخبز الهبوز، وحرفة الثوب السوداني.'
  },
  '/contact': {
    title: 'تواصل مع زول بالهفوف | الاستفسارات والدعم',
    description: 'تواصل مع زول لطلب قياس خاص، حجز مناسبة، طلب قهوة بالجملة أو الدعم. اتصل بفريقنا أو راسلنا بالبريد أو واتساب.'
  },
  '/faq': {
    title: 'الأسئلة الشائعة | زول',
    description: 'إجابات عن طلبات زول والدفع ومواعيد التوصيل والاسترجاع وطلبات الخياطة الخاصة، بالعربية والإنجليزية.'
  },
  '/shipping-policy': {
    title: 'سياسة الشحن والتوصيل | زول',
    description: 'مواعيد التوصيل من زول ورسوم الشحن حسب المنطقة وتتبع الطلبات وخيارات الاستلام في الهفوف وبقية مناطق السعودية.'
  },
  '/return-refund-policy': {
    title: 'سياسة الاسترجاع والاستبدال | زول',
    description: 'متى وكيف تعيد طلب زول، وما الذي يمكن استبداله، وكيف تُعالج المبالغ المستردة بعد وصول المنتج إلينا.'
  },
  '/privacy-policy': {
    title: 'سياسة الخصوصية | زول',
    description: 'كيف يجمع زول بياناتك الشخصية ويستخدمها ويحميها، وكيف تمارس حقوقك في الخصوصية داخل السعودية.'
  },
  '/terms-and-conditions': {
    title: 'الشروط والأحكام | زول',
    description: 'الشروط التي تنظّم الشراء من زول والحسابات والتوصيل والاسترجاع، مكتوبة لعملائنا في السعودية.'
  },
  '/cookie-policy': {
    title: 'سياسة ملفات تعريف الارتباط | زول',
    description: 'ملفات تعريف الارتباط التي يستخدمها زول، ووظيفة كل ملف، وكيف تغيّر اختياراتك في أي وقت.'
  },
  '/data-deletion': {
    title: 'طلب حذف بيانات الحساب | زول',
    description: 'اطلب حذف حسابك في زول وبياناتك الشخصية. اعرف ما يُحذف وما يجب الاحتفاظ به والمدة المتوقعة.'
  },
  '/track-order': {
    title: 'تتبع طلبك | زول',
    description: 'تتبع طلبك من زول برقم الطلب واعرف آخر حالة توصيل مسجلة.'
  },
  '/cart': {
    title: 'سلة التسوق | زول',
    description: 'راجع المنتجات في سلة تسوقك قبل إتمام الطلب.'
  },
  '/checkout': {
    title: 'إتمام الطلب بأمان | زول',
    description: 'أكمل طلبك من زول مع بيانات الدفع والتوصيل الآمنة.'
  },
  '/wishlist': {
    title: 'المفضلة | زول',
    description: 'منتجاتك المحفوظة من زول لمتابعتها لاحقاً.'
  },
  '/login': {
    title: 'تسجيل الدخول | زول',
    description: 'سجّل الدخول إلى حسابك في زول.'
  },
  '/register': {
    title: 'إنشاء حساب | زول',
    description: 'أنشئ حساباً في زول لتتبع الطلبات وحفظ المفضلة.'
  },
  '/payment-simulate': {
    title: 'الدفع | زول',
    description: 'خطوة الدفع الآمنة في زول.'
  },
  '/404': {
    title: 'الصفحة غير موجودة | زول',
    description: 'الصفحة المطلوبة غير متاحة. عُد إلى الصفحة الرئيسية لزول أو تصفّح المتجر.'
  },
  '/dashboard': {
    title: 'لوحة الحساب | زول',
    description: 'حسابك في زول وطلباتك وفواتيرك.'
  },
  '/admin': {
    title: 'بوابة الإدارة | زول',
    description: 'بوابة عمليات زول الخاصة.'
  },
  '/map-selection': {
    title: 'اختيار الموقع | زول',
    description: 'اختر موقعك على الخريطة لإكمال بيانات التوصيل.'
  }
};

// Arabic metadata for store category and collection routes.
const ARABIC_CATEGORY_SEO_INFO: Record<string, { title: string; desc: string; keywords: string }> = {
  coffee: {
    title: 'قهوة مختصة في الهفوف | بيت القهوة زول',
    desc: 'استمتع بقهوة أرابيكا مختارة بعناية، ولاتيه الزعفران، والقهوة الباردة، ومشروبات الشاي المحضّرة في فرع زول بالهفوف.',
    keywords: 'قهوة مختصة, قهوة الهفوف, مقهى الهفوف, لاتيه الزعفران, زول'
  },
  bakery: {
    title: 'مخبوزات ووجبات خفيفة سودانية في الهفوف | زول',
    desc: 'تعرّف على مخبوزات زول الطازجة: خبز الهبوز السوداني التقليدي، والغريبة بالزعفران، والسمبوكس المحمّص، المخبوزة يومياً في الهفوف.',
    keywords: 'مخبوزات سودانية, مخبز الهفوف, خبز الهبوز, غريبة الزعفران, سمبوكس, زول'
  },
  market: {
    title: 'بقالة وسوق سوداني في الهفوف | زول',
    desc: 'تسوق من زول الكركديه العضوي، والصمغ العربي الخام، ومنتجات السودان التراثية المختارة بعناية من فرعنا في الهفوف.',
    keywords: 'سوق سوداني, بقالة الهفوف, كركديه, صمغ عربي, منتجات سودانية, زول'
  },
  fashion: {
    title: 'عبايات وأزياء سودانية في الهفوف | زول',
    desc: 'اكتشف أزياء زول النسائية: الثوب السوداني المستورد والعبايات المطرزة بخيوط الذهب، مع اختيارات للمناسبات والاستخدام اليومي.',
    keywords: 'عبايات الهفوف, أزياء سودانية, ثوب سوداني, أزياء نسائية, زول'
  },
  thobes: {
    title: 'ثياب سودانية وملابس رجالية في الهفوف | زول',
    desc: 'تسوق الثياب السودانية البيضاء الفاخرة والغتر والتصاميم التراثية العصرية المفصّلة بعناية من متجر زول في الهفوف.',
    keywords: 'ثياب سودانية, ثوب الهفوف, ملابس رجالية, غترة, زول'
  }
};

const ARABIC_COLLECTION_SEO_INFO: Record<string, { title: string; desc: string; keywords: string }> = {
  'ZOAL Specialty Roasters': {
    title: 'مجموعة محامص زول المختصة | قهوة فاخرة أحادية المصدر',
    desc: 'قهوة أحادية المصدر وخلطات مختارة بعناية ومحمّصة في الهفوف.',
    keywords: 'محامص زول, قهوة أحادية المصدر, قهوة سعودية, خلطات قهوة'
  },
  'Sudan Bakery Heritage': {
    title: 'مخبوزات التراث السوداني | خبز وحلويات تقليدية',
    desc: 'خبز الهبوز التقليدي وحلويات الغريبة بالزبدة المخبوزة بوصفات تراثية.',
    keywords: 'مخبوزات سودانية, خبز تقليدي, حلويات تراثية, زول'
  },
  'Kordofan Organic Co.': {
    title: 'منتجات كردفان العضوية | كركديه وصمغ عربي طبيعي',
    desc: 'كركديه مجفف بالشمس وصمغ عربي خام من كردفان، مختارة بعناية.',
    keywords: 'كردفان, كركديه عضوي, صمغ عربي, منتجات طبيعية'
  },
  'Artisan Sudanese Weaves': {
    title: 'المنسوجات السودانية الحرفية | حرير وقطن فاخر',
    desc: 'أقمشة وثياب سودانية منسوجة يدوياً بخيوط حريرية وقطنية فاخرة.',
    keywords: 'منسوجات سودانية, ثوب سوداني, حرير, قطن فاخر'
  }
};

// Breadcrumb labels are localized with the same words the client SEO map uses.
const ARABIC_BREADCRUMB_LABELS: Record<string, string> = {
  Home: 'الرئيسية',
  Store: 'المتجر',
  Portfolio: 'المعرض',
  'About Us': 'عن زول',
  Branches: 'الفروع',
  Blog: 'المدونة',
  Contact: 'تواصل معنا',
  FAQ: 'الأسئلة الشائعة',
  'Privacy Policy': 'سياسة الخصوصية',
  'Terms & Conditions': 'الشروط والأحكام',
  'Shipping Policy': 'سياسة الشحن',
  'Al Hofuf Store': 'متجر الهفوف',
  'Delivery to Al Ahsa': 'التوصيل إلى الأحساء',
  'Delivery to Dammam': 'التوصيل إلى الدمام',
  'Return Policy': 'سياسة الاسترجاع',
  'Cookie Policy': 'سياسة الكوكيز',
  'Track Order': 'تتبع الطلب'
};

// Account, checkout and operational views must never enter the search index.
const PRIVATE_PATHS = [
  '/admin',
  '/dashboard',
  '/checkout',
  '/cart',
  '/track-order',
  '/wishlist',
  '/login',
  '/register',
  '/payment-simulate',
  '/map-selection'
];

// Main automatic SEO generation function using Gemini with standard fallbacks
export async function generateSEOMetadata(pathUrl: string, query: Record<string, any>, host: string): Promise<any> {
  const baseUrl = `https://${host}`;
  const explicitLang = String(query.lang || query.hl || '').trim().toLowerCase();
  const lang: 'ar' | 'en' = explicitLang === 'ar' ? 'ar' : explicitLang === 'en' ? 'en' : getLanguageFromPath(pathUrl);
  const normalizedPath = stripLanguagePrefix(pathUrl) || '/';
  const cacheKey = buildSeoCacheKey(pathUrl, query, host);
  const cachedSeo = readSeoCache(cacheKey);
  if (cachedSeo) {
    return cachedSeo;
  }

  const brandSettings = await getBrandingSettings();
  // The public brand is ZOAL. The stored legal name stays available for contact data.
  const brandName = 'ZOAL';
  const localizeHref = (href: string): string => {
    if (lang !== 'ar' || typeof href !== 'string' || !href.startsWith(baseUrl)) return href;
    const rest = href.slice(baseUrl.length) || '/';
    return `${baseUrl}${localizedPath(rest, 'ar')}`;
  };

  // Default values
  let seoTitle = `${ZOAL_BRAND.canonicalName} | Al Hofuf Coffee, Bakery, Thobes & Fashion`;
  let seoDesc = `${brandName} is a Saudi brand based in Al Hofuf, offering specialty coffee, fresh bakery, Sudanese thobes, abayas and market essentials.`;
  let seoKeywords = `${brandName.toLowerCase()}, luxury saudi fashion, specialty coffee hofuf, royal bisht, saudi couture, sandstone accessories, al-ahsa fashion`;
  let ogType = 'website';
  let ogImage = resolveSocialImage(brandSettings.businessLogo);
  let ogImageAlt = '';
  let robots = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
  let status = 200;
  if (PRIVATE_PATHS.some((route) => normalizedPath === route || normalizedPath.startsWith(`${route}/`))) {
    robots = 'noindex, nofollow';
  }
  let productSchema: any = null;
  let articleSchema: any = null;
  let webPageSchema: any = null;
  let regionPage: ReturnType<typeof getRegionPageByPath> = null;
  let canonicalPath = normalizedPath;
  let resolvedProductId = '';
  let resolvedCategoryId = '';
  let resolvedCollectionName = '';
  let breadcrumbs: any[] = [
    {
      '@type': 'ListItem',
      'position': 1,
      'name': 'Home',
      'item': `${baseUrl}/`
    }
  ];

  // Determine dynamic routing type
  const isProductPage = normalizedPath.includes('/product/') || query.product;
  const isCategoryPage = normalizedPath.includes('/category/') || query.category;
  const isCollectionPage = normalizedPath.includes('/collection/') || query.collection;
  const isBlogPage = normalizedPath.includes('/blog/') || query.post || (normalizedPath === '/blog' && query.id);

  if (isProductPage) {
    // Extract product ID
    let prodId = String(query.product || '');
    if (!prodId && normalizedPath.includes('/product/')) {
      prodId = normalizedPath.split('/product/')[1]?.split('?')[0] || '';
    }

    const productLookup = await getProduct(prodId);
    const product = productLookup.value;
    const reviewGroupId = String(product?.group_id || product?.product_group_id || '').trim().toUpperCase();
    const productIsReviewHidden = isHiddenUntilReviewGroup(reviewGroupId) || isSplitSourceGroup(reviewGroupId);

    if (product && !productIsReviewHidden) {
      // Arabic records win when the visitor asked for Arabic.
      const productName = lang === 'ar'
        ? (product.name_ar || product.nameAr || product.name)
        : product.name;
      const productDescription = lang === 'ar'
        ? (product.description_ar || product.short_description_ar || product.descriptionAr || `${productName} من متجر زول في الهفوف.`)
        : (product.description || product.subDescription || `${productName} - ZOAL Al Hofuf.`);

      // Deterministic bilingual metadata: category-aware local or KSA/GCC scope.
      const productSeo = buildCatalogSeo({
        groupId: product.group_id || product.product_group_id,
        category: product.category,
        nameEn: product.nameEn || product.name_en || product.name,
        nameAr: product.nameAr || product.name_ar || product.nameAr,
        titleEn: product.title_en || product.titleEn || product.nameEn || product.name,
        titleAr: product.title_ar || product.titleAr || product.nameAr || product.name_ar || '',
        shortDescriptionEn: product.shortDescription || product.short_description || product.short_description_en,
        shortDescriptionAr: product.short_description_ar || product.shortDescriptionAr,
        descriptionEn: product.description || product.description_en,
        descriptionAr: product.description_ar || product.descriptionAr,
        images: Array.isArray(product.images) ? product.images : [],
        imageCount: Array.isArray(product.images) ? product.images.length : 1
      });
      seoTitle = lang === 'ar' ? productSeo.seo_title_ar : productSeo.seo_title_en;
      seoDesc = lang === 'ar' ? productSeo.meta_description_ar : productSeo.meta_description_en;
      seoKeywords = lang === 'ar' ? productSeo.seo_keywords_ar : productSeo.seo_keywords_en;
      ogImageAlt = lang === 'ar' ? productSeo.image_alt_ar : productSeo.image_alt_en;
      // Product detail pages always live at the store URL with a product query.
      canonicalPath = '/store';
      resolvedProductId = String(product.id);
      ogType = 'product';
      if (product.images && product.images.length > 0) {
        ogImage = product.images[0];
      }

      // Titles and descriptions are fixed templates so the metadata always matches
      // the product name, price and stock shown on the page.

      // Build Schema.org Product (JSON-LD)
      const productImageUrls = (Array.isArray(product.images) && product.images.length > 0 ? product.images : [ogImage])
        .filter(Boolean)
        .map((img: string) => (img.startsWith('http') ? img : `${baseUrl}${img.startsWith('/') ? '' : '/'}${img}`));
      const productAltList = lang === 'ar' ? productSeo.image_alts_ar : productSeo.image_alts_en;
      const productImageObjects = productImageUrls.map((url: string, index: number) => ({
        '@type': 'ImageObject',
        'url': url,
        'name': productAltList[index] || ogImageAlt,
        'caption': productAltList[index] || ogImageAlt
      }));
      const altProductName = lang === 'ar'
        ? (product.name || product.name_en || product.nameEn || '')
        : (product.name_ar || product.nameAr || '');
      const productBrandName = typeof product.brand === 'string' ? product.brand.trim() : '';
      const productPrice = Number(product.salePrice || product.price) || 0;
      const hasRealPrice = productPrice > 0 && product.price_needs_review !== true;
      const hasStockState = typeof product.inventory === 'number' && Number.isFinite(product.inventory);
      // Price and stock are published only when they are real values. Seeded
      // mock reviews are not published as ratings.
      const productOffers = hasRealPrice || hasStockState ? {
        '@type': 'Offer',
        'url': `${baseUrl}/store?product=${product.id}`,
        'priceCurrency': product.currency || brandSettings.currency || 'SAR',
        ...(hasRealPrice ? { 'price': productPrice.toFixed(2) } : {}),
        ...(hasStockState ? { 'availability': product.inventory > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' } : {}),
        'itemCondition': 'https://schema.org/NewCondition',
        'seller': {
          '@type': 'Organization',
          '@id': `${baseUrl}/#localbusiness`,
          'name': ZOAL_BRAND.canonicalName
        }
      } : undefined;
      productSchema = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        '@id': `${baseUrl}/store?product=${product.id}#product`,
        'url': `${baseUrl}/store?product=${product.id}`,
        'name': productName,
        ...(altProductName && altProductName !== productName ? { 'alternateName': altProductName } : {}),
        'image': productImageObjects,
        'description': trimDescription(productDescription, 500),
        'sku': product.sku || `ZOAL-${String(product.id).slice(0, 8).toUpperCase()}`,
        ...(productBrandName ? { 'brand': { '@type': 'Brand', 'name': productBrandName } } : {}),
        'category': lang === 'ar' ? productSeo.category_label_ar : productSeo.category_label_en,
        'keywords': seoKeywords,
        'inLanguage': lang === 'ar' ? 'ar-SA' : 'en',
        'offers': productOffers
      };

      breadcrumbs.push({
        '@type': 'ListItem',
        'position': 2,
        'name': 'Store',
        'item': `${baseUrl}/store`
      });
      breadcrumbs.push({
        '@type': 'ListItem',
        'position': 3,
        'name': productName,
        'item': `${baseUrl}/store?product=${product.id}`
      });
    } else if (productLookup.state === 'unavailable') {
      // A database failure is temporary: return 503 and keep the page out of the index.
      status = 503;
      robots = 'noindex, nofollow';
      seoTitle = lang === 'ar' ? 'المنتج غير متاح مؤقتاً | زول' : 'Product Temporarily Unavailable | ZOAL';
      seoDesc = lang === 'ar'
        ? 'تعذّر تحميل هذا المنتج الآن. يرجى المحاولة مرة أخرى بعد قليل.'
        : 'We could not load this product right now. Please try again shortly.';
      ogType = 'website';
      breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Store', 'item': `${baseUrl}/store` });
    } else {
      // A missing or removed product must return a real 404 and noindex metadata.
      status = 404;
      robots = 'noindex, nofollow';
      seoTitle = lang === 'ar' ? 'المنتج غير موجود | زول' : 'Product Not Found | ZOAL';
      seoDesc = lang === 'ar'
        ? 'المنتج الذي طلبته غير متاح. تصفّح متجر زول لمنتجات أخرى.'
        : 'The product you requested is not available. Browse the ZOAL store for other products.';
      ogType = 'website';
      breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Store', 'item': `${baseUrl}/store` });
    }
  } else if (isCategoryPage) {
    let catId = String(query.category || '');
    if (!catId && normalizedPath.includes('/category/')) {
      catId = normalizedPath.split('/category/')[1]?.split('?')[0] || '';
    }
    try { catId = decodeURIComponent(catId); } catch {}
    catId = catId.trim().toLowerCase();
    canonicalPath = '/store';
    resolvedCategoryId = catId;
    const categoryContent = catId in CATEGORY_CONTENT
      ? CATEGORY_CONTENT[catId as keyof typeof CATEGORY_CONTENT]
      : null;
    const info = categoryContent
      ? {
          title: categoryContent.title[lang],
          desc: categoryContent.description[lang],
          keywords: categoryContent.keywords[lang]
        }
      : lang === 'ar'
        ? (ARABIC_CATEGORY_SEO_INFO[catId] || {
            title: 'تسوق حسب القسم | متجر زول',
            desc: 'تصفّح أقسام متجر زول: القهوة المختصة، المخبوزات، السوق التراثي، الأزياء الراقية، والثياب الفاخرة.',
            keywords: 'أقسام متجر زول, تسوق, زول'
          })
        : (CATEGORY_SEO_INFO[catId] || {
            title: 'Shop by Category | ZOAL Store',
            desc: 'Browse ZOAL categories: specialty coffee, fresh bakery, heritage market, fashion, and luxury thobes in Al Hofuf.',
            keywords: 'zoal categories, shop by category, saudi store'
          });
    seoTitle = info.title;
    seoDesc = info.desc;
    seoKeywords = `${info.keywords}, ${seoKeywords}`;

    // Fixed metadata only: generated copy could disagree with the visible page.

    breadcrumbs.push({
      '@type': 'ListItem',
      'position': 2,
      'name': categoryContent ? categoryContent.label[lang] : catId.toUpperCase(),
      'item': `${baseUrl}/store?category=${catId}`
    });
  } else if (isCollectionPage) {
    let collectionName = query.collection || '';
    if (!collectionName && normalizedPath.includes('/collection/')) {
      collectionName = decodeURIComponent(normalizedPath.split('/collection/')[1]?.split('?')[0]);
    }
    canonicalPath = '/store';
    resolvedCollectionName = collectionName;
    const info = lang === 'ar'
      ? (ARABIC_COLLECTION_SEO_INFO[collectionName] || {
          title: `${collectionName} | مجموعة مختارة من زول`,
          desc: `مجموعة مختارة بعناية من ${collectionName} من متجر زول في الهفوف.`,
          keywords: `${collectionName}, زول, مجموعات فاخرة`
        })
      : (COLLECTION_SEO_INFO[collectionName] || {
          title: `${collectionName} Curated Collection | ${brandSettings.businessName}`,
          desc: `A special curated enterprise selection of ${collectionName} products of exceptional craft.`,
          keywords: `${collectionName.toLowerCase()}, special collections, luxury saudi`
        });
    seoTitle = info.title;
    seoDesc = info.desc;
    seoKeywords = `${info.keywords}, ${seoKeywords}`;

    // Fixed metadata only.

    breadcrumbs.push({
      '@type': 'ListItem',
      'position': 2,
      'name': 'Store',
      'item': `${baseUrl}/store`
    });
    breadcrumbs.push({
      '@type': 'ListItem',
      'position': 3,
      'name': collectionName,
      'item': `${baseUrl}/store?collection=${encodeURIComponent(collectionName)}`
    });
  } else if (isBlogPage) {
    let blogId = String(query.post || query.id || '');
    if (!blogId && normalizedPath.includes('/blog/')) {
      const rawSlug = normalizedPath.slice(normalizedPath.indexOf('/blog/') + 6).split('/')[0] || '';
      try {
        blogId = decodeURIComponent(rawSlug);
      } catch {
        blogId = rawSlug;
      }
    }
    const articleLookup = await getBlogArticle(blogId);
    const article = articleLookup.value;
    if (article) {
      const titleAr = article.title_ar || article.titleAr;
      const excerptAr = article.excerpt_ar || article.excerptAr;
      const activeTitle = (lang === 'ar' && titleAr) ? titleAr : (article.title || '');
      const activeExcerpt = lang === 'ar'
        ? (excerptAr || article.content_ar?.slice(0, 150) || 'مقال من مدونة زول بالهفوف.')
        : (article.excerpt || article.excerptAr || (article.content || '').slice(0, 150));
      const articleSlug = article.slug || article.id;
      const articleCategory = article.category?.name || article.category || article.zoal_blog_categories?.name || '';
      const articleCategoryAr = article.category?.name_ar || article.category_ar || article.zoal_blog_categories?.name_ar || '';
      seoTitle = `${activeTitle} | ${lang === 'ar' ? 'مدونة زول' : 'ZOAL Journal'}`;
      seoDesc = activeExcerpt || activeTitle;
      if (articleCategory) {
        const categoryLabel = lang === 'ar' && articleCategoryAr ? articleCategoryAr : articleCategory;
        seoKeywords = `${String(categoryLabel).toLowerCase()}, blog, ${seoKeywords}`;
      }
      const articleImage = article.featured_image || article.featuredImage || article.image;
      if (articleImage) ogImage = articleImage;
      ogType = 'article';
      canonicalPath = `/blog/${encodeURIComponent(articleSlug)}`;

      const authorName = lang === 'ar'
        ? (article.author_name_ar || article.authorNameAr || article.author || article.author_name || article.authorName || brandSettings.businessName)
        : (article.author || article.author_name || article.authorName || brandSettings.businessName);
      const absoluteImage = (value?: string) => {
        if (!value) return null;
        return value.startsWith('http') ? value : `${baseUrl}${value.startsWith('/') ? '' : '/'}${value}`;
      };
      articleSchema = {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        'headline': activeTitle,
        'description': trimDescription(activeExcerpt || activeTitle, 300),
        'image': [absoluteImage(articleImage) || (ogImage.startsWith('http') ? ogImage : `${baseUrl}${ogImage}`)],
        'datePublished': article.published_at || article.publishedAt || article.created_at || undefined,
        'dateModified': article.updated_at || article.updatedAt || article.published_at || article.created_at || undefined,
        'inLanguage': lang === 'ar' ? 'ar-SA' : 'en',
        'author': { '@type': 'Person', 'name': authorName },
        'publisher': { '@id': `${baseUrl}/#organization` },
        'articleSection': lang === 'ar' && articleCategoryAr ? articleCategoryAr : (articleCategory || undefined)
      };

      // Fixed metadata only.

      breadcrumbs.push({
        '@type': 'ListItem',
        'position': 2,
        'name': 'Blog',
        'item': `${baseUrl}/blog`
      });
      breadcrumbs.push({
        '@type': 'ListItem',
        'position': 3,
        'name': activeTitle,
        'item': `${baseUrl}/blog/${articleSlug}`
      });
    } else if (articleLookup.state === 'unavailable') {
      status = 503;
      robots = 'noindex, nofollow';
      seoTitle = lang === 'ar' ? 'المقال غير متاح مؤقتاً | مدونة زول' : 'Article Temporarily Unavailable | ZOAL Journal';
      seoDesc = lang === 'ar'
        ? 'تعذّر تحميل هذا المقال الآن. يرجى المحاولة مرة أخرى بعد قليل.'
        : 'We could not load this article right now. Please try again shortly.';
      ogType = 'website';
      breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Blog', 'item': `${baseUrl}/blog` });
    } else {
      status = 404;
      robots = 'noindex, nofollow';
      seoTitle = lang === 'ar' ? 'المقال غير موجود | مدونة زول' : 'Article Not Found | ZOAL Journal';
      seoDesc = lang === 'ar'
        ? 'المقال الذي طلبته غير متاح. زر مدونة زول لقراءة قصص أخرى.'
        : 'The article you requested is not available. Visit the ZOAL Journal for other stories.';
      ogType = 'website';
      breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Blog', 'item': `${baseUrl}/blog` });
    }
  } else {
    // Static Routes Mapping
    switch (normalizedPath) {
      case '/':
      case '/home':
        seoTitle = `${ZOAL_BRAND.canonicalName} | Al Hofuf Coffee, Bakery, Thobes & Fashion`;
        seoDesc = `Visit ZOAL in Al Hofuf for specialty coffee, fresh bakery and snacks, Sudanese thobes, abayas, fashion and grocery essentials. Find our flagship lounge.`;
        break;
      case '/cart':
        seoTitle = `Shopping Cart | ${brandName}`;
        seoDesc = 'Review the items in your ZOAL cart before checkout.';
        break;
      case '/wishlist':
        seoTitle = `Wishlist | ${brandName}`;
        seoDesc = 'Your saved ZOAL products, kept for later.';
        break;
      case '/checkout':
        seoTitle = `Secure Checkout | ${brandName}`;
        seoDesc = 'Complete your ZOAL order with secure payment and delivery details.';
        break;
      case '/login':
        seoTitle = `Sign In | ${brandName}`;
        seoDesc = 'Sign in to your ZOAL account.';
        break;
      case '/register':
        seoTitle = `Create an Account | ${brandName}`;
        seoDesc = 'Create a ZOAL account to track orders and save favourites.';
        break;
      case '/payment-simulate':
        seoTitle = `Payment | ${brandName}`;
        seoDesc = 'Secure ZOAL payment step.';
        break;
      case '/404':
        seoTitle = `Page Not Found | ZOAL`;
        seoDesc = 'The page you requested is not available. Return to the ZOAL home page or browse the store.';
        robots = 'noindex, nofollow';
        break;
      case '/data-deletion':
        seoTitle = `Request Account Data Deletion | ${brandName}`;
        seoDesc = 'Request deletion of your ZOAL account and personal data. See what is removed, what we must retain, and how long it takes.';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Data Deletion', 'item': `${baseUrl}/data-deletion` });
        break;
      case '/store':
        seoTitle = `Shop All Collections in Al Hofuf | ZOAL Store`;
        seoDesc = 'Shop ZOAL thobes, abayas, specialty coffee, bakery and Sudanese market essentials. Filter by category, sort by price, and see live availability and prices in SAR.';
        seoKeywords = `zoal store, saudi thobe, luxury abaya, specialty coffee, sandstone homeware`;
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Store', 'item': `${baseUrl}/store` });
        break;
      case '/portfolio':
        seoTitle = `Lookbook & Collections | ZOAL`;
        seoDesc = 'See the ZOAL lookbook: gold-thread tailoring, Sudanese thobes, silk abayas and the collections photographed at our Al Hofuf flagship lounge.';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Portfolio', 'item': `${baseUrl}/portfolio` });
        break;
      case '/about':
        seoTitle = `Our Story & Heritage | ZOAL`;
        seoDesc = 'Learn how ZOAL brings Sudanese tailoring together with specialty coffee, bakery and market essentials under one Saudi house in Al Hofuf.';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'About Us', 'item': `${baseUrl}/about` });
        break;
      case '/branches':
        seoTitle = `Store Locations & Branches | ZOAL`;
        seoDesc = 'Find ZOAL branches, opening hours, phone numbers and directions. Visit us in Al Hofuf for fittings, coffee tastings and new launches.';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Branches', 'item': `${baseUrl}/branches` });
        break;
      case '/blog':
        seoTitle = `Journal: Coffee, Craft & Heritage | ZOAL`;
        seoDesc = 'Read ZOAL stories on saffron coffee rituals, wood-fired Hoboz bread and the craft of the Sudanese Toob.';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Blog', 'item': `${baseUrl}/blog` });
        break;
      case '/contact':
        seoTitle = `Contact ZOAL Al Hofuf | Private Inquiries & Support`;
        seoDesc = 'Contact ZOAL for custom fittings, event bookings, bulk coffee orders or support. Reach our team by phone, email or WhatsApp.';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Contact', 'item': `${baseUrl}/contact` });
        break;
      case '/faq':
        seoTitle = `Frequently Asked Questions | ZOAL`;
        seoDesc = 'Answers on ZOAL orders, payment, delivery times, returns and custom tailoring requests, in Arabic and English.';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'FAQ', 'item': `${baseUrl}/faq` });
        break;
      case '/privacy-policy':
        seoTitle = `Privacy Policy | ZOAL`;
        seoDesc = 'How ZOAL collects, uses and protects your personal data, and how to exercise your privacy rights in Saudi Arabia.';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Privacy Policy', 'item': `${baseUrl}/privacy-policy` });
        break;
      case '/terms-and-conditions':
        seoTitle = `Terms and Conditions | ZOAL`;
        seoDesc = 'The terms that govern ZOAL purchases, accounts, delivery and returns, written for customers in Saudi Arabia.';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Terms & Conditions', 'item': `${baseUrl}/terms-and-conditions` });
        break;
      case '/shipping-policy':
        seoTitle = `Shipping and Delivery Policy | ZOAL`;
        seoDesc = 'ZOAL delivery windows, shipping fees by region, order tracking and pickup options for Al Hofuf and the rest of Saudi Arabia.';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Shipping Policy', 'item': `${baseUrl}/shipping-policy` });
        break;
      case '/return-refund-policy':
        seoTitle = `Return and Refund Policy | ZOAL`;
        seoDesc = 'When and how to return a ZOAL order, what can be exchanged, and how refunds are processed after we receive your item.';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Return Policy', 'item': `${baseUrl}/return-refund-policy` });
        break;
      case '/cookie-policy':
        seoTitle = `Cookie Policy | ZOAL`;
        seoDesc = 'The cookies ZOAL uses, what each one does, and how to change your cookie choices at any time.';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Cookie Policy', 'item': `${baseUrl}/cookie-policy` });
        break;
      case '/track-order':
        seoTitle = `Track Your Order | ZOAL`;
        seoDesc = 'Track a ZOAL order with your order ID and see the latest recorded delivery status.';
        robots = 'noindex, nofollow';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Track Order', 'item': `${baseUrl}/track-order` });
        break;
      case '/dashboard':
        seoTitle = `Account Dashboard | ${brandName}`;
        seoDesc = 'Your ZOAL account, orders and invoices.';
        robots = 'noindex, nofollow';
        break;
      case '/admin':
        seoTitle = `Admin Portal | ${brandName}`;
        seoDesc = 'Private ZOAL operations portal.';
        robots = 'noindex, nofollow';
        break;
    }

    // Static public routes use the reviewed Arabic copy when Arabic was requested.
    const arabicStatic = ARABIC_STATIC_SEO[normalizedPath === '/home' ? '/' : normalizedPath];
    if (lang === 'ar' && arabicStatic) {
      seoTitle = arabicStatic.title;
      seoDesc = arabicStatic.description;
    }

    // Regional service pages use shared availability facts and metadata.
    regionPage = getRegionPageByPath(normalizedPath);
    if (regionPage) {
      seoTitle = regionPage.title[lang];
      seoDesc = regionPage.description[lang];
      seoKeywords = regionPage.keywords[lang];
      breadcrumbs.push({
        '@type': 'ListItem',
        'position': 2,
        'name': regionPage.breadcrumb.en,
        'item': `${baseUrl}${regionPage.path}`
      });
    }

    // Unknown paths must be real 404s, not indexable copies of the home page.
    const knownStaticPaths = new Set([
      '/', '/home', '/store', '/portfolio', '/about', '/branches', '/blog', '/contact', '/faq',
      '/privacy-policy', '/terms-and-conditions', '/shipping-policy', '/return-refund-policy',
      '/cookie-policy', '/data-deletion', '/track-order', '/dashboard', '/admin', '/login',
      '/register', '/404', '/cart', '/checkout', '/wishlist', '/payment-simulate', '/map-selection',
      '/locations/al-hofuf', '/delivery/al-ahsa', '/delivery/dammam'
    ]);
    if (!knownStaticPaths.has(normalizedPath)) {
      status = 404;
      robots = 'noindex, nofollow';
      seoTitle = lang === 'ar' ? 'الصفحة غير موجودة | زول' : 'Page Not Found | ZOAL';
      seoDesc = lang === 'ar'
        ? 'الصفحة المطلوبة غير متاحة. عُد إلى الصفحة الرئيسية لزول أو تصفّح المتجر.'
        : 'The page you requested is not available. Return to the ZOAL home page or browse the store.';
    }
  }

  // A product has one canonical URL. Category and collection filters are dropped
  // when a product is open, so the same product never has two canonical URLs.
  const productCanonicalId = resolvedProductId || (query.product ? String(query.product) : '');
  const canonicalParams = [
    productCanonicalId ? `product=${encodeURIComponent(productCanonicalId)}` : null,
    !productCanonicalId && (query.category || resolvedCategoryId) ? `category=${encodeURIComponent(String(query.category || resolvedCategoryId))}` : null,
    !productCanonicalId && (query.collection || resolvedCollectionName) ? `collection=${encodeURIComponent(String(query.collection || resolvedCollectionName))}` : null
  ].filter(Boolean) as string[];
  const canonicalQuery = canonicalParams.length ? `?${canonicalParams.join('&')}` : '';
  const canonicalBase = `${baseUrl}${localizedPath(canonicalPath, lang)}${canonicalQuery}`;
  const canonical = canonicalBase;

  if (productSchema) {
    productSchema['@id'] = localizeHref(productSchema['@id']);
    if (productSchema.url) productSchema.url = localizeHref(productSchema.url);
    if (productSchema.offers?.url) productSchema.offers.url = localizeHref(productSchema.offers.url);
  }
  if (articleSchema) {
    articleSchema['@id'] = `${canonical}#article`;
    articleSchema['url'] = canonical;
    articleSchema['mainEntityOfPage'] = { '@type': 'WebPage', '@id': canonical };
  }

  // City landing pages describe a WebPage and a City, never a second store branch.
  if (regionPage) {
    webPageSchema = {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      '@id': `${canonical}#webpage`,
      'url': canonical,
      'name': seoTitle,
      'description': seoDesc,
      'inLanguage': lang === 'ar' ? 'ar-SA' : 'en',
      'isPartOf': { '@id': `${baseUrl}/#website` },
      'publisher': { '@id': `${baseUrl}/#organization` },
      'about': regionPage.hasPhysicalStore
        ? { '@type': 'Store', '@id': `${baseUrl}/#localbusiness`, 'name': ZOAL_BRAND.canonicalName }
        : {
            '@type': 'City',
            'name': regionPage.cityName[lang],
            'containedInPlace': { '@type': 'Country', 'name': 'Saudi Arabia' }
          }
    };
  }

  const localizedBreadcrumbs = breadcrumbs.map((crumb: any) => ({
    ...crumb,
    item: localizeHref(crumb.item),
    name: lang === 'ar' ? (ARABIC_BREADCRUMB_LABELS[crumb.name] || crumb.name) : crumb.name
  }));

  // Pre-bake fully built response object
  const seoResult = {
    title: seoTitle,
    description: trimDescription(seoDesc),
    keywords: seoKeywords,
    canonical: canonical,
    robots: robots,
    ogType: ogType,
    ogImage: ogImage.startsWith('http') ? ogImage : `${baseUrl}${ogImage}`,
    ogImageAlt: ogImageAlt || seoTitle,
    businessName: ZOAL_BRAND.canonicalName,
    breadcrumbs: localizedBreadcrumbs,
    productSchema: productSchema,
    articleSchema: articleSchema,
    webPageSchema: webPageSchema,
    basePath: canonicalPath,
    brandSettings: brandSettings,
    lang: lang,
    status: status
  };

  // Cache only successful pages. Missing or temporarily unavailable pages must
  // be able to recover as soon as the product, article or database is back.
  if (status === 200) {
    writeSeoCache(cacheKey, seoResult);
  }

  return seoResult;
}

function escapeHtmlAttribute(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// JSON-LD must not be able to close its own script element.
function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

// Injects the fully rendered Server SEO metadata into index.html head.
// The HTTP status is returned with the HTML so missing pages send a real 404
// and temporary database failures send a noindex 503.
export async function injectServerSEO(htmlTemplate: string, req: any): Promise<{ html: string; status: number }> {
  const host = req.get('host') || 'www.alzoal.sa';
  const pathUrl = req.path;
  const seo = await generateSEOMetadata(pathUrl, req.query, host);
  const status = seo.status === 404 ? 404 : seo.status === 503 ? 503 : 200;
  const lang: 'ar' | 'en' = seo.lang === 'ar' ? 'ar' : 'en';
  const isAr = lang === 'ar';
  const base = `https://${host}`;

  // 1. One clean URL per language: /page and /ar/page. Article paths use
  // their resolved slug so legacy query links point to the right alternates.
  const normalizedPath = seo.basePath || stripLanguagePrefix(pathUrl) || '/';
  const canonicalQueryIndex = seo.canonical.indexOf('?');
  const cleanQuery = canonicalQueryIndex >= 0 ? seo.canonical.slice(canonicalQueryIndex) : '';
  const altLangEn = `${base}${localizedPath(normalizedPath, 'en')}${cleanQuery}`;
  const altLangAr = `${base}${localizedPath(normalizedPath, 'ar')}${cleanQuery}`;

  // Private pages are noindex, so they get no alternate language links.
  const isIndexable = status === 200 && !String(seo.robots).includes('noindex');
  const canonicalTag = status === 200
    ? `<link rel="canonical" href="${escapeHtmlAttribute(seo.canonical)}" />`
    : '';
  const alternateLanguagesTags = isIndexable ? `
    <link rel="alternate" hreflang="ar" href="${escapeHtmlAttribute(altLangAr)}" />
    <link rel="alternate" hreflang="en" href="${escapeHtmlAttribute(altLangEn)}" />
    <link rel="alternate" hreflang="x-default" href="${escapeHtmlAttribute(altLangEn)}" />
  ` : '';

  // 2. Structured JSON-LD Organization, LocalBusiness, Breadcrumbs, Product and Article
  const sameAs = [...new Set([...ZOAL_SOCIAL_PROFILES, seo.brandSettings.instagram, seo.brandSettings.twitter].filter(Boolean))];
  const businessLogo = seo.brandSettings.businessLogo.startsWith('http')
    ? seo.brandSettings.businessLogo
    : `${base}${seo.brandSettings.businessLogo}`;
  const faviconHref = seo.brandSettings.favicon.startsWith('http')
    ? seo.brandSettings.favicon
    : `${base}${seo.brandSettings.favicon}`;
  const postalAddress = {
    '@type': 'PostalAddress',
    'streetAddress': ZOAL_BRANCH.streetAddress,
    'addressLocality': ZOAL_BRANCH.addressLocality,
    'addressRegion': ZOAL_BRANCH.addressRegion,
    'postalCode': ZOAL_BRANCH.postalCode,
    'addressCountry': ZOAL_BRANCH.addressCountry
  };
  const branchLocations = ZOAL_BRANCHES.map((branch) => ({
    '@type': 'Store',
    '@id': `${base}/#location-${branch.id}`,
    'name': branch.name,
    'address': {
      '@type': 'PostalAddress',
      ...('streetAddress' in branch ? { 'streetAddress': branch.streetAddress } : {}),
      'addressLocality': branch.addressLocality,
      'addressRegion': branch.addressRegion,
      ...('postalCode' in branch ? { 'postalCode': branch.postalCode } : {}),
      'addressCountry': branch.addressCountry
    },
    ...('lat' in branch ? { 'geo': { '@type': 'GeoCoordinates', 'latitude': branch.lat, 'longitude': branch.lng } } : {}),
    'parentOrganization': { '@id': `${base}/#organization` }
  }));
  const websiteSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${base}/#website`,
    'name': ZOAL_BRAND.canonicalName,
    'alternateName': [...ZOAL_BRAND.alternateNames],
    'url': base,
    'inLanguage': ['en', 'ar'],
    'publisher': { '@id': `${base}/#organization` }
  };
  const organizationSchema = {
    '@context': 'https://schema.org',
    '@type': ['Organization', 'Store'],
    '@id': `${base}/#organization`,
    'name': ZOAL_BRAND.canonicalName,
    'alternateName': [...ZOAL_BRAND.alternateNames],
    'url': base,
    'logo': {
      '@type': 'ImageObject',
      'url': businessLogo
    },
    'email': seo.brandSettings.email || undefined,
    'telephone': seo.brandSettings.phone || undefined,
    'address': postalAddress,
    'location': branchLocations,
    'contactPoint': {
      '@type': 'ContactPoint',
      'telephone': seo.brandSettings.phone || undefined,
      'contactType': 'customer support',
      'areaServed': 'SA',
      'availableLanguage': ['Arabic', 'English']
    },
    'sameAs': sameAs.length > 0 ? sameAs : undefined
  };
  const localBusinessSchema = {
    '@context': 'https://schema.org',
    '@type': ['LocalBusiness', 'CoffeeShop', 'Bakery', 'GroceryStore', 'ClothingStore'],
    '@id': `${base}/#localbusiness`,
    'name': ZOAL_BRAND.canonicalName,
    'alternateName': [...ZOAL_BRAND.alternateNames],
    'url': base,
    'image': businessLogo,
    'logo': { '@type': 'ImageObject', 'url': businessLogo },
    'telephone': seo.brandSettings.phone || undefined,
    'email': seo.brandSettings.email || undefined,
    'address': postalAddress,
    'location': branchLocations,
    'geo': {
      '@type': 'GeoCoordinates',
      'latitude': ZOAL_BRANCH.lat,
      'longitude': ZOAL_BRANCH.lng
    },
    'openingHoursSpecification': [{
      '@type': 'OpeningHoursSpecification',
      'dayOfWeek': ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      'opens': '08:00',
      'closes': '00:00'
    }],
    'priceRange': 'SAR',
    'currenciesAccepted': 'SAR',
    'areaServed': [
      { '@type': 'City', 'name': 'Al Hofuf' },
      { '@type': 'AdministrativeArea', 'name': 'Al Ahsa' },
      { '@type': 'City', 'name': 'Dammam' },
      { '@type': 'Country', 'name': 'Saudi Arabia' }
    ],
    'hasMap': `https://www.google.com/maps/search/?api=1&query=${ZOAL_BRANCH.lat},${ZOAL_BRANCH.lng}`,
    'sameAs': sameAs.length > 0 ? sameAs : undefined,
    'parentOrganization': { '@id': `${base}/#organization` }
  };
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    'name': ZOAL_BRAND.canonicalName,
    'itemListElement': seo.breadcrumbs
  };

  // Stable ids let the client replace these blocks instead of adding a second copy.
  const jsonLdScripts = `
    <script type="application/ld+json" id="schema-website">${serializeJsonLd(websiteSchema)}</script>
    <script type="application/ld+json" id="schema-organization">${serializeJsonLd(organizationSchema)}</script>
    <script type="application/ld+json" id="schema-localbusiness">${serializeJsonLd(localBusinessSchema)}</script>
    <script type="application/ld+json" id="schema-breadcrumb">${serializeJsonLd(breadcrumbSchema)}</script>
    ${seo.webPageSchema ? `<script type="application/ld+json" id="schema-webpage">${serializeJsonLd(seo.webPageSchema)}</script>` : ''}
    ${seo.productSchema ? `<script type="application/ld+json" id="schema-product">${serializeJsonLd(seo.productSchema)}</script>` : ''}
    ${seo.articleSchema ? `<script type="application/ld+json" id="schema-article">${serializeJsonLd(seo.articleSchema)}</script>` : ''}
  `;

  // 4. Assemble the server-rendered tags block
  const seoTagsBlock = `
    <!-- Server-rendered SEO for crawlers and link previews -->
    <title>${escapeHtmlAttribute(seo.title)}</title>
    <meta name="description" content="${escapeHtmlAttribute(seo.description)}" />
    ${seo.keywords ? `<meta name="keywords" content="${escapeHtmlAttribute(seo.keywords)}" />` : ''}
    <meta name="robots" content="${escapeHtmlAttribute(seo.robots)}" />
    ${canonicalTag}
    ${alternateLanguagesTags}

    <!-- OpenGraph -->
    <meta property="og:type" content="${escapeHtmlAttribute(seo.ogType)}" />
    <meta property="og:title" content="${escapeHtmlAttribute(seo.title)}" />
    <meta property="og:description" content="${escapeHtmlAttribute(seo.description)}" />
    <meta property="og:url" content="${escapeHtmlAttribute(seo.canonical)}" />
    <meta property="og:image" content="${escapeHtmlAttribute(seo.ogImage)}" />
    <meta property="og:image:alt" content="${escapeHtmlAttribute(seo.ogImageAlt || seo.title)}" />
    <meta property="og:site_name" content="${escapeHtmlAttribute(seo.businessName)}" />
    <meta property="og:locale" content="${isAr ? 'ar_SA' : 'en_US'}" />
    <meta property="og:locale:alternate" content="${isAr ? 'en_US' : 'ar_SA'}" />

    <!-- Twitter -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtmlAttribute(seo.title)}" />
    <meta name="twitter:description" content="${escapeHtmlAttribute(seo.description)}" />
    <meta name="twitter:image" content="${escapeHtmlAttribute(seo.ogImage)}" />
    <meta name="twitter:image:alt" content="${escapeHtmlAttribute(seo.ogImageAlt || seo.title)}" />

    <!-- Browser icons -->
    <link rel="icon" href="${escapeHtmlAttribute(faviconHref)}" />
    <link rel="apple-touch-icon" sizes="180x180" href="${base}${BRANDING.APPLE_TOUCH_ICON}" />

    <!-- JSON-LD -->
    ${jsonLdScripts}
  `;

  // Replace the template tags with the single server-rendered set.
  let cleanedHtml = htmlTemplate;

  cleanedHtml = cleanedHtml.replace(/<title>[\s\S]*?<\/title>/gi, '');
  cleanedHtml = cleanedHtml.replace(/<meta[^>]*?name=["']description["'][^>]*?>/gi, '');
  cleanedHtml = cleanedHtml.replace(/<meta[^>]*?name=["']keywords["'][^>]*?>/gi, '');
  cleanedHtml = cleanedHtml.replace(/<meta[^>]*?name=["']robots["'][^>]*?>/gi, '');
  cleanedHtml = cleanedHtml.replace(/<link[^>]*?rel=["']canonical["'][^>]*?>/gi, '');
  cleanedHtml = cleanedHtml.replace(/<link[^>]*?rel=["']alternate["'][^>]*?>/gi, '');
  cleanedHtml = cleanedHtml.replace(/<link[^>]*?rel=["'](?:shortcut icon|apple-touch-icon|icon)["'][^>]*?>/gi, '');
  cleanedHtml = cleanedHtml.replace(/<meta[^>]*?property=["']og:[^>]*?["'][^>]*?>/gi, '');
  // The template wrote Twitter tags with property=, so match either attribute.
  cleanedHtml = cleanedHtml.replace(/<meta[^>]*?(?:name|property)=["']twitter:[^>]*?>/gi, '');

  // Language and direction are correct before the first paint.
  cleanedHtml = cleanedHtml.replace(/<html[^>]*>/i, `<html lang="${lang}" dir="${isAr ? 'rtl' : 'ltr'}">`);
  cleanedHtml = cleanedHtml.replace('<head>', `<head>${seoTagsBlock}`);

  return { html: cleanedHtml, status };
}
