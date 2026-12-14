import { Pool } from 'pg';
import { GoogleGenAI, Type } from '@google/genai';
import { PRODUCTS, ARTICLES } from '../src/data.ts';
import { friendlyToUUID } from '../src/lib/uuidMapper.ts';

// Cache to prevent calling Gemini API or Database repeatedly for same static requests
const seoCache = new Map<string, any>();

// Branding and catalog data change rarely. A short TTL keeps crawl responses fast
// without serving stale prices for long.
const SEO_DATA_TTL_MS = 60_000;
// After the TTL the old value is still served while a refresh runs in the background,
// so a cache miss never blocks a page render.
const SEO_STALE_TTL_MS = 5 * 60_000;
const SEO_QUERY_TIMEOUT_MS = 5000;

// Generated copy is disabled: metadata must match the visible product, price and stock.
const ENABLE_GENERATED_SEO = false;
let brandingCache: { value: any; at: number } | null = null;
const productCache = new Map<string, { value: any | null; at: number }>();
const productInFlight = new Map<string, Promise<any | null>>();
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
      ssl: { rejectUnauthorized: false },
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

// Shared Gemini client utility (Server-side ONLY, User-Agent set for telemetry)
let _aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  if (!_aiClient) {
    _aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || '',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return _aiClient;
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
    businessLogo: '/images/branding/zoal%20logo.4.jpeg',
    favicon: '/images/branding/zoal%20logo.4.jpeg',
    address: 'Abu Bakr As Siddiq Rd, Almuallimeen, Al Hofuf 36361, Saudi Arabia',
    email: 'alzoal3003@gmail.com',
    phone: '+966 56 769 9315',
    instagram: 'https://instagram.com/alzoal',
    twitter: 'https://twitter.com/alzoal',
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
        businessLogo: row.business_logo || defaultSettings.businessLogo,
        favicon: row.favicon || defaultSettings.favicon,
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
// product on each cold request.
async function readProduct(id: string): Promise<any | null> {
  const pool = getSeoPool();
  if (!pool) {
    return staticProduct(id);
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
        return data;
      }
    }
  } catch (err: any) {
    console.warn('⚠️ Server SEO: Error fetching product from DB, using fallback PRODUCTS:', err.message || err);
  }
  return staticProduct(id);
}

// Product metadata is cached per id, and a stale copy is served while it refreshes.
async function getProduct(id: string): Promise<any | null> {
  if (!id) {
    return null;
  }
  const cached = productCache.get(id);
  if (cached) {
    const age = Date.now() - cached.at;
    if (age < SEO_DATA_TTL_MS) {
      return cached.value;
    }
    if (age < SEO_STALE_TTL_MS) {
      void refreshProduct(id);
      return cached.value;
    }
  }
  return refreshProduct(id);
}

function refreshProduct(id: string): Promise<any | null> {
  const pending = productInFlight.get(id);
  if (pending) {
    return pending;
  }
  const request = readProduct(id)
    .then((value) => {
      productCache.set(id, { value, at: Date.now() });
      return value;
    })
    .finally(() => {
      productInFlight.delete(id);
    });
  productInFlight.set(id, request);
  return request;
}

// Structured category info map for rich automatic meta tags
const CATEGORY_SEO_INFO: Record<string, { title: string; desc: string; keywords: string }> = {
  coffee: {
    title: 'ZOAL Specialty Coffee & Premium Brews | Al Hofuf Cafe',
    desc: 'Indulge in 100% Specialist Grade Arabica, double-extracted Obsidian roast, Taif rose saffron tea, and signature Royal Saffron Gold Lattes crafted meticulously in Al Hofuf.',
    keywords: 'specialty coffee hofuf, saudi coffee, saffron latte, obsidian cold brew, taif rose tea, luxury saudi cafe'
  },
  bakery: {
    title: 'Sudanese Heritage Bakery & Fresh Stone-Fired Flatbread',
    desc: 'Experience our authentic Sudanese flatbread (Hoboz), Golden Saffron Ghoriba Biscuits, and crispy spiced savory Sambuxas stone-fired on wood-burning hearths daily.',
    keywords: 'sudanese bakery, hoboz bread, ghoriba cookies, traditional sudanese sambuxa, hand-kneaded bread'
  },
  market: {
    title: 'Heritage Organic Sudanese Market & Gourmet Groceries',
    desc: 'Acquire premium handpicked Kordofan hibiscus flowers (Karkadeh), raw pristine Hashab Gum Arabic elixirs, and authentic natural gourmet Sudanese pantry products.',
    keywords: 'karkadeh hibiscus, gum arabic hashab, organic kordofan flowers, gourmet sudanese groceries, premium saudi ingredients'
  },
  fashion: {
    title: 'Atelier Premium Sudanese Women’s Toob & Royal Silk Abayas',
    desc: 'Discover absolute modish luxury. Exquisite imported women’s Toob dresses detailed with metallic silk and majestically embroidered Royal Silk Abayas.',
    keywords: 'sudanese toob, luxury silk abaya, designer modest wear, saudi women fashion, couture gold embroidery'
  },
  thobes: {
    title: 'Royal Sovereign Bisht Thobes & Sovereign Cashmere Ghutras',
    desc: 'Explore the bespoke pinnacle of traditional menswear. Pristine Luxury Sudanese White Thobes and custom tailored modern heritage silhouettes in Al Hofuf.',
    keywords: 'luxury saudi thobe, royal bisht thobe, cashmere ghutras, bespoke saudi menswear, al-ahsa tailoring'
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
    title: 'زول | أزياء سعودية وقهوة مختصة وأدوات منزلية',
    description: 'اكتشف زول في الهفوف: الثياب والعبايات، القهوة المختصة، المخبوزات الطازجة، احتياجات السوق، وأدوات منزلية من الحجر الرملي بروح الضيافة السعودية.'
  },
  '/store': {
    title: 'تسوق جميع المجموعات | متجر زول',
    description: 'تسوق من زول الثياب والعبايات والقهوة المختصة والمخبوزات والأدوات المنزلية. تابع الفئات والأسعار والتوفر مباشرة بالريال السعودي.'
  },
  '/portfolio': {
    title: 'المعرض والمجموعات | زول',
    description: 'شاهد معرض زول: تطريز بخيوط الذهب، الثياب المفصّلة، العبايات الحريرية، ومجموعات مصوّرة في مشغلنا بالهفوف.'
  },
  '/about': {
    title: 'قصتنا وإرثنا | زول',
    description: 'تعرّف على كيف يجمع زول بين إرث الخياطة في الأحساء والقهوة المختصة والمخبوزات والأدوات المنزلية تحت بيت سعودي واحد.'
  },
  '/branches': {
    title: 'فروعنا ومواقع المتاجر | زول',
    description: 'اعرف فروع زول وأوقات العمل وأرقام الهاتف والاتجاهات. زرنا في الهفوف للقياسات وتذوّق القهوة وأحدث الإصدارات.'
  },
  '/blog': {
    title: 'المدونة: القهوة والحرفة والإرث | زول',
    description: 'اقرأ قصص زول عن تقاليد القهوة السعودية، تطريز الزري، عمارة الأحساء، وإصدارات المجموعات الموسمية.'
  },
  '/contact': {
    title: 'تواصل معنا والاستفسارات | زول',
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
  const brandSettings = await getBrandingSettings();
  // The public brand is ZOAL. The stored legal name stays available for contact data.
  const brandName = 'ZOAL';
  const baseUrl = `https://${host}`;
  const lang: 'ar' | 'en' = String(query.lang || '').toLowerCase() === 'ar' ? 'ar' : 'en';
  const canonicalUrl = `${baseUrl}${pathUrl}`;

  // Default values
  let seoTitle = `${brandSettings.businessName} | Premium Coffee, Pastry, Couture, & Sandstone Accessories`;
  let seoDesc = `${brandSettings.businessName} is a premium Saudi brand based in Al Hofuf, offering curated specialty coffee, exquisite couture (Royal Sovereign Bisht Thobes), custom Al-Ula ghutras, and luxury sandstone homeware accessories.`;
  let seoKeywords = `${brandName.toLowerCase()}, luxury saudi fashion, specialty coffee hofuf, royal bisht, saudi couture, sandstone accessories, al-ahsa fashion`;
  let ogType = 'website';
  let ogImage = brandSettings.businessLogo;
  let robots = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
  if (PRIVATE_PATHS.some((route) => pathUrl === route || pathUrl.startsWith(`${route}/`))) {
    robots = 'noindex, nofollow';
  }
  let productSchema: any = null;
  let breadcrumbs: any[] = [
    {
      '@type': 'ListItem',
      'position': 1,
      'name': 'Home',
      'item': `${baseUrl}/`
    }
  ];

  // Check cache first
  const cacheKey = `${pathUrl}?${JSON.stringify(query)}`;
  if (seoCache.has(cacheKey)) {
    return seoCache.get(cacheKey);
  }

  // Determine dynamic routing type
  const isProductPage = pathUrl.includes('/product/') || query.product;
  const isCategoryPage = pathUrl.includes('/category/') || query.category;
  const isCollectionPage = pathUrl.includes('/collection/') || query.collection;
  const isBlogPage = pathUrl.includes('/blog/') || query.post || (pathUrl === '/blog' && query.id);

  if (isProductPage) {
    // Extract product ID
    let prodId = String(query.product || '');
    if (!prodId && pathUrl.includes('/product/')) {
      prodId = pathUrl.split('/product/')[1]?.split('?')[0] || '';
    }

    const product = await getProduct(prodId);
    
    if (product) {
      // Arabic records win when the visitor asked for Arabic.
      const productName = lang === 'ar'
        ? (product.name_ar || product.nameAr || product.name)
        : product.name;
      const productDescription = (lang === 'ar' ? (product.description_ar || product.short_description_ar) : product.description)
        || product.description
        || `${productName} - ZOAL Al Hofuf.`;

      // Create static fallback title and desc
      seoTitle = lang === 'ar'
        ? `${productName} | متجر زول`
        : `${productName} | ZOAL Store`;
      seoDesc = productDescription;
      seoKeywords = lang === 'ar'
        ? `${productName}, ${product.category}, زول, الهفوف, السعودية`
        : `${productName.toLowerCase()}, ${product.category}, ${brandName.toLowerCase()}, luxury saudi`;
      ogType = 'product';
      if (product.images && product.images.length > 0) {
        ogImage = product.images[0];
      }

      // Titles and descriptions are fixed templates so the metadata always matches
      // the product name, price and stock shown on the page.
      if (ENABLE_GENERATED_SEO) {
        try {
          const aiPrompt = `Generate optimized Enterprise SEO meta tags (Title, Description, Keywords) in English for this luxury Saudi product:
Name: ${product.name}
Category: ${product.category}
Description: ${product.description}
Story: ${product.story || ''}
Specifications: ${JSON.stringify(product.specifications || {})}

Ensure:
1. Title is highly attractive, premium, under 60 characters, and contains "${brandSettings.businessName}".
2. Description is compelling, search-optimized, under 155 characters.
3. Keywords are comma-separated and highly relevant.`;

          const response = await getAiClient().models.generateContent({
            model: "gemini-3.5-flash",
            contents: aiPrompt,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  keywords: { type: Type.STRING }
                },
                required: ["title", "description", "keywords"]
              }
            }
          });

          const geminiData = JSON.parse(response.text || '{}');
          if (geminiData.title) seoTitle = geminiData.title;
          if (geminiData.description) seoDesc = geminiData.description;
          if (geminiData.keywords) seoKeywords = geminiData.keywords;
          console.log(`✨ Server SEO: Generated metadata automatically via Gemini for Product "${product.name}"`);
        } catch (err: any) {
          console.warn(`⚠️ Server SEO: Gemini generation failed for product ${product.name}, falling back to dynamic rules:`, err.message || err);
        }
      }

      // Build Schema.org Product (JSON-LD)
      productSchema = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        '@id': `${baseUrl}/store?product=${product.id}#product`,
        'name': productName,
        'image': product.images ? product.images.map(img => img.startsWith('http') ? img : `${baseUrl}${img}`) : [ogImage],
        'description': productDescription,
        'sku': product.sku || `ZOAL-${product.id.toUpperCase()}`,
        'brand': {
          '@type': 'Brand',
          'name': brandName
        },
        'offers': {
          '@type': 'Offer',
          'url': `${baseUrl}/store?product=${product.id}`,
          'priceCurrency': product.currency || brandSettings.currency || 'SAR',
          'price': (Number(product.salePrice || product.price) || 0).toFixed(2),
          'availability': product.inventory > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
          'itemCondition': 'https://schema.org/NewCondition',
          'seller': {
            '@type': 'Organization',
            'name': brandSettings.businessName
          }
        },
        // Ratings appear only when real customer reviews exist.
        'aggregateRating': product.rating && Array.isArray(product.reviews) && product.reviews.length > 0 ? {
          '@type': 'AggregateRating',
          'ratingValue': Number(product.rating).toFixed(1),
          'reviewCount': product.reviews.length,
          'bestRating': '5',
          'worstRating': '1'
        } : undefined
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
        'name': product.name,
        'item': `${baseUrl}/store?product=${product.id}`
      });
    } else {
      // A missing or removed product must not inherit unrelated site metadata.
      seoTitle = 'Shop All Collections | ZOAL Store';
      seoDesc = 'Shop ZOAL thobes, abayas, specialty coffee, bakery and homeware. Filter by category, sort by price, and see live availability and prices in SAR.';
      ogType = 'website';
      breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Store', 'item': `${baseUrl}/store` });
    }
  } else if (isCategoryPage) {
    let catId = query.category || '';
    if (!catId && pathUrl.includes('/category/')) {
      catId = pathUrl.split('/category/')[1]?.split('?')[0];
    }
    const info = CATEGORY_SEO_INFO[catId] || CATEGORY_SEO_INFO['coffee'];
    seoTitle = `${info.title} | ${brandSettings.businessName}`;
    seoDesc = info.desc;
    seoKeywords = `${info.keywords}, ${seoKeywords}`;

    // Fixed metadata only: generated copy could disagree with the visible page.
    if (ENABLE_GENERATED_SEO) {
      try {
        const aiPrompt = `Generate optimized Enterprise SEO meta tags (Title, Description, Keywords) in English for the "${catId}" category of ${brandSettings.businessName}. We offer curated coffee, Sudanese bakery, organic groceries, women drapes and royal bisht thobes.
Ensure:
1. Title is highly professional, premium, under 60 characters.
2. Description is elegant, under 155 characters.
3. Keywords are comma-separated and highly relevant.`;

        const response = await getAiClient().models.generateContent({
          model: "gemini-3.5-flash",
          contents: aiPrompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                keywords: { type: Type.STRING }
              },
              required: ["title", "description", "keywords"]
            }
          }
        });

        const geminiData = JSON.parse(response.text || '{}');
        if (geminiData.title) seoTitle = geminiData.title;
        if (geminiData.description) seoDesc = geminiData.description;
        if (geminiData.keywords) seoKeywords = geminiData.keywords;
        console.log(`✨ Server SEO: Generated metadata automatically via Gemini for Category "${catId}"`);
      } catch (err: any) {
        console.warn(`⚠️ Server SEO: Gemini generation failed for category ${catId}:`, err.message || err);
      }
    }

    breadcrumbs.push({
      '@type': 'ListItem',
      'position': 2,
      'name': catId.toUpperCase(),
      'item': `${baseUrl}/store?category=${catId}`
    });
  } else if (isCollectionPage) {
    let collectionName = query.collection || '';
    if (!collectionName && pathUrl.includes('/collection/')) {
      collectionName = decodeURIComponent(pathUrl.split('/collection/')[1]?.split('?')[0]);
    }
    const info = COLLECTION_SEO_INFO[collectionName] || {
      title: `${collectionName} Curated Collection | ${brandSettings.businessName}`,
      desc: `A special curated enterprise selection of ${collectionName} products of exceptional craft.`,
      keywords: `${collectionName.toLowerCase()}, special collections, luxury saudi`
    };
    seoTitle = info.title;
    seoDesc = info.desc;
    seoKeywords = `${info.keywords}, ${seoKeywords}`;

    // Fixed metadata only.
    if (ENABLE_GENERATED_SEO) {
      try {
        const aiPrompt = `Generate optimized Enterprise SEO meta tags (Title, Description, Keywords) in English for the special curated "${collectionName}" collection at ${brandSettings.businessName}.
Ensure:
1. Title is majestic and premium, under 60 characters.
2. Description is appealing, under 155 characters.
3. Keywords are comma-separated and highly relevant.`;

        const response = await getAiClient().models.generateContent({
          model: "gemini-3.5-flash",
          contents: aiPrompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                keywords: { type: Type.STRING }
              },
              required: ["title", "description", "keywords"]
            }
          }
        });

        const geminiData = JSON.parse(response.text || '{}');
        if (geminiData.title) seoTitle = geminiData.title;
        if (geminiData.description) seoDesc = geminiData.description;
        if (geminiData.keywords) seoKeywords = geminiData.keywords;
        console.log(`✨ Server SEO: Generated metadata automatically via Gemini for Collection "${collectionName}"`);
      } catch (err: any) {
        console.warn(`⚠️ Server SEO: Gemini generation failed for collection ${collectionName}:`, err.message || err);
      }
    }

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
    let blogId = query.post || query.id || '';
    if (!blogId && pathUrl.includes('/blog/')) {
      blogId = pathUrl.split('/blog/')[1]?.split('?')[0];
    }
    const article = ARTICLES.find(art => art.id === blogId);
    if (article) {
      seoTitle = `${article.title} | ZOAL Journal`;
      seoDesc = article.excerpt || article.content.slice(0, 150);
      seoKeywords = `${article.category.toLowerCase()}, blog, ${seoKeywords}`;
      if (article.image) ogImage = article.image;
      ogType = 'article';

      // Fixed metadata only.
      if (ENABLE_GENERATED_SEO) {
        try {
          const aiPrompt = `Generate optimized Enterprise SEO meta tags (Title, Description, Keywords) in English for this cultural and luxury Saudi blog article:
Title: ${article.title}
Category: ${article.category}
Excerpt: ${article.excerpt}
Content Summary: ${article.content.slice(0, 500)}...

Ensure:
1. Title is highly optimized, engaging, under 60 characters.
2. Description is compelling, summarizing the piece under 155 characters.
3. Keywords are comma-separated and highly relevant.`;

          const response = await getAiClient().models.generateContent({
            model: "gemini-3.5-flash",
            contents: aiPrompt,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  keywords: { type: Type.STRING }
                },
                required: ["title", "description", "keywords"]
              }
            }
          });

          const geminiData = JSON.parse(response.text || '{}');
          if (geminiData.title) seoTitle = geminiData.title;
          if (geminiData.description) seoDesc = geminiData.description;
          if (geminiData.keywords) seoKeywords = geminiData.keywords;
          console.log(`✨ Server SEO: Generated metadata automatically via Gemini for Blog Post "${article.title}"`);
        } catch (err: any) {
          console.warn(`⚠️ Server SEO: Gemini generation failed for blog ${article.title}:`, err.message || err);
        }
      }

      breadcrumbs.push({
        '@type': 'ListItem',
        'position': 2,
        'name': 'Blog',
        'item': `${baseUrl}/blog`
      });
      breadcrumbs.push({
        '@type': 'ListItem',
        'position': 3,
        'name': article.title,
        'item': `${baseUrl}/blog?post=${article.id}`
      });
    }
  } else {
    // Static Routes Mapping
    switch (pathUrl) {
      case '/':
      case '/home':
        seoTitle = `${brandName} | Saudi Couture, Specialty Coffee & Homeware`;
        seoDesc = `Explore ZOAL in Al Hofuf: traditional thobes and abayas, specialty coffee, fresh bakery, market essentials and sandstone homeware, all with Saudi hospitality.`;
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
        seoTitle = `Shop All Collections | ZOAL Store`;
        seoDesc = 'Shop ZOAL thobes, abayas, specialty coffee, bakery and homeware. Filter by category, sort by price, and see live availability and prices in SAR.';
        seoKeywords = `zoal store, saudi thobe, luxury abaya, specialty coffee, sandstone homeware`;
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Store', 'item': `${baseUrl}/store` });
        break;
      case '/portfolio':
        seoTitle = `Lookbook & Collections | ZOAL`;
        seoDesc = 'See the ZOAL lookbook: gold-thread zari work, tailored thobes, silk abayas and the collections photographed at our Al Hofuf atelier.';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Portfolio', 'item': `${baseUrl}/portfolio` });
        break;
      case '/about':
        seoTitle = `Our Story & Heritage | ZOAL`;
        seoDesc = 'Learn how ZOAL brings Al-Ahsa tailoring heritage together with specialty coffee, bakery and homeware under one Saudi house.';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'About Us', 'item': `${baseUrl}/about` });
        break;
      case '/branches':
        seoTitle = `Store Locations & Branches | ZOAL`;
        seoDesc = 'Find ZOAL branches, opening hours, phone numbers and directions. Visit us in Al Hofuf for fittings, coffee tastings and new launches.';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Branches', 'item': `${baseUrl}/branches` });
        break;
      case '/blog':
        seoTitle = `Journal: Coffee, Craft & Heritage | ZOAL`;
        seoDesc = 'Read ZOAL stories on Saudi coffee rituals, zari embroidery, Al-Ahsa architecture and seasonal collection launches.';
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Blog', 'item': `${baseUrl}/blog` });
        break;
      case '/contact':
        seoTitle = `Contact & Private Inquiries | ZOAL`;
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
    const arabicStatic = ARABIC_STATIC_SEO[pathUrl === '/home' ? '/' : pathUrl];
    if (lang === 'ar' && arabicStatic) {
      seoTitle = arabicStatic.title;
      seoDesc = arabicStatic.description;
    }
  }

  // Canonical follows the language that was actually rendered, and keeps the product id.
  const productParam = query.product ? `product=${encodeURIComponent(String(query.product))}` : '';
  const canonicalBase = `${baseUrl}${pathUrl}${productParam ? `?${productParam}` : ''}`;
  const canonical = lang === 'ar' ? `${canonicalBase}${productParam ? '&' : '?'}lang=ar` : canonicalBase;

  const localizedBreadcrumbs = lang === 'ar'
    ? breadcrumbs.map((crumb: any) => ({
        ...crumb,
        name: ARABIC_BREADCRUMB_LABELS[crumb.name] || crumb.name
      }))
    : breadcrumbs;

  // Pre-bake fully built response object
  const seoResult = {
    title: seoTitle,
    description: seoDesc,
    keywords: seoKeywords,
    canonical: canonical,
    robots: robots,
    ogType: ogType,
    ogImage: ogImage.startsWith('http') ? ogImage : `${baseUrl}${ogImage}`,
    businessName: brandSettings.businessName,
    breadcrumbs: localizedBreadcrumbs,
    productSchema: productSchema,
    brandSettings: brandSettings,
    lang: lang
  };

  // Save to cache
  seoCache.set(cacheKey, seoResult);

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

// Injects the fully rendered Server SEO metadata into index.html head
export async function injectServerSEO(htmlTemplate: string, req: any): Promise<string> {
  const host = req.get('host') || 'alzoal.com';
  const pathUrl = req.path;
  const seo = await generateSEOMetadata(pathUrl, req.query, host);
  const lang: 'ar' | 'en' = seo.lang === 'ar' ? 'ar' : 'en';
  const isAr = lang === 'ar';
  const base = `https://${host}`;

  // 1. One clean URL per page. Arabic is the same URL with ?lang=ar, which the app honours.
  const productParam = req.query?.product ? `product=${encodeURIComponent(String(req.query.product))}` : '';
  const cleanUrl = `${base}${pathUrl}${productParam ? `?${productParam}` : ''}`;
  const altLangAr = `${cleanUrl}${productParam ? '&' : '?'}lang=ar`;
  const altLangEn = cleanUrl;

  // Private pages are noindex, so they get no alternate language links.
  const isIndexable = !String(seo.robots).includes('noindex');
  const alternateLanguagesTags = isIndexable ? `
    <link rel="alternate" hreflang="ar" href="${escapeHtmlAttribute(altLangAr)}" />
    <link rel="alternate" hreflang="en" href="${escapeHtmlAttribute(altLangEn)}" />
    <link rel="alternate" hreflang="x-default" href="${escapeHtmlAttribute(altLangEn)}" />
  ` : '';

  // 2. Structured JSON-LD Organization / Store schema
  const sameAs = [seo.brandSettings.instagram, seo.brandSettings.twitter].filter(Boolean);
  const organizationSchema = {
    '@context': 'https://schema.org',
    '@type': ['Organization', 'Store'],
    '@id': `${base}/#organization`,
    'name': seo.brandSettings.businessName,
    'url': seo.brandSettings.website || base,
    'logo': {
      '@type': 'ImageObject',
      'url': seo.brandSettings.businessLogo.startsWith('http') ? seo.brandSettings.businessLogo : `${base}${seo.brandSettings.businessLogo}`
    },
    'email': seo.brandSettings.email || undefined,
    'telephone': seo.brandSettings.phone || undefined,
    'address': {
      '@type': 'PostalAddress',
      'streetAddress': seo.brandSettings.address || undefined,
      'addressLocality': 'Al Hofuf',
      'addressRegion': 'Eastern Province',
      'addressCountry': 'SA'
    },
    'contactPoint': {
      '@type': 'ContactPoint',
      'telephone': seo.brandSettings.phone || undefined,
      'contactType': 'customer support',
      'areaServed': 'SA',
      'availableLanguage': ['Arabic', 'English']
    },
    'sameAs': sameAs.length > 0 ? sameAs : undefined
  };

  // 3. Structured JSON-LD Breadcrumbs
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    'itemListElement': seo.breadcrumbs
  };

  // Stable ids let the client replace these blocks instead of adding a second copy.
  const jsonLdScripts = `
    <script type="application/ld+json" id="schema-organization">${serializeJsonLd(organizationSchema)}</script>
    <script type="application/ld+json" id="schema-breadcrumb">${serializeJsonLd(breadcrumbSchema)}</script>
    ${seo.productSchema ? `<script type="application/ld+json" id="schema-product">${serializeJsonLd(seo.productSchema)}</script>` : ''}
  `;

  // 4. Assemble the server-rendered tags block
  const seoTagsBlock = `
    <!-- Server-rendered SEO for crawlers and link previews -->
    <title>${escapeHtmlAttribute(seo.title)}</title>
    <meta name="description" content="${escapeHtmlAttribute(seo.description)}" />
    <meta name="robots" content="${escapeHtmlAttribute(seo.robots)}" />
    <link rel="canonical" href="${escapeHtmlAttribute(seo.canonical)}" />
    ${alternateLanguagesTags}

    <!-- OpenGraph -->
    <meta property="og:type" content="${escapeHtmlAttribute(seo.ogType)}" />
    <meta property="og:title" content="${escapeHtmlAttribute(seo.title)}" />
    <meta property="og:description" content="${escapeHtmlAttribute(seo.description)}" />
    <meta property="og:url" content="${escapeHtmlAttribute(seo.canonical)}" />
    <meta property="og:image" content="${escapeHtmlAttribute(seo.ogImage)}" />
    <meta property="og:image:alt" content="${escapeHtmlAttribute(seo.title)}" />
    <meta property="og:site_name" content="${escapeHtmlAttribute(seo.businessName)}" />
    <meta property="og:locale" content="${isAr ? 'ar_SA' : 'en_US'}" />
    <meta property="og:locale:alternate" content="${isAr ? 'en_US' : 'ar_SA'}" />

    <!-- Twitter -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtmlAttribute(seo.title)}" />
    <meta name="twitter:description" content="${escapeHtmlAttribute(seo.description)}" />
    <meta name="twitter:image" content="${escapeHtmlAttribute(seo.ogImage)}" />
    <meta name="twitter:image:alt" content="${escapeHtmlAttribute(seo.title)}" />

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
  cleanedHtml = cleanedHtml.replace(/<meta[^>]*?property=["']og:[^>]*?["'][^>]*?>/gi, '');
  // The template wrote Twitter tags with property=, so match either attribute.
  cleanedHtml = cleanedHtml.replace(/<meta[^>]*?(?:name|property)=["']twitter:[^>]*?>/gi, '');

  // Language and direction are correct before the first paint.
  cleanedHtml = cleanedHtml.replace(/<html[^>]*>/i, `<html lang="${lang}" dir="${isAr ? 'rtl' : 'ltr'}">`);
  cleanedHtml = cleanedHtml.replace('<head>', `<head>${seoTagsBlock}`);

  return cleanedHtml;
}
