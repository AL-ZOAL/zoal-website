import { Client } from 'pg';
import { ARTICLES } from '../src/data';
import { friendlyToUUID } from '../src/lib/uuidMapper';
import { getLanguageFromPath, localizedPath, stripLanguagePrefix } from '../src/lib/languageUrls';
import { getSupabaseClient } from './supabase';
import { pgSslOptions } from '../backend/pg_tls';

// Cache to prevent calling Gemini API or Database repeatedly for same static requests
const seoCache = new Map<string, any>();

const DEFAULT_BRANDING_LOGO = '/images/branding/zoallogo-transparent.png';
const DEFAULT_BRANDING_FAVICON = '/images/branding/zoallogo-favicon.png';
const DEFAULT_SOCIAL_IMAGE = '/images/branding/zoallogo-og.jpg';
const LEGACY_BRANDING_LOGOS = new Set([
  '/images/branding/zoallogo.jpg',
  '/images/branding/zoal%20logo.4.jpeg',
  '/images/branding/zoal logo.4.jpeg',
  '/images/branding/zoal-logo.jpg',
  '/images/branding/zoal-logo-4.jpg',
  '/images/branding/zoal-logo-4.png',
  '/images/zoal-logo-4.jpg',
  '/images/zoal_logo_transparent.png',
  '/images/branding/zoal%20logo,4-1.jpeg',
  '/assets/branding/zoal-main-logo.jpg',
  '/assets/branding/favicon.jpg'
]);
const resolveBrandingLogo = (value: unknown): string => {
  if (typeof value !== 'string' || !value.trim()) return DEFAULT_BRANDING_LOGO;
  const cleaned = value.trim();
  return LEGACY_BRANDING_LOGOS.has(cleaned) ? DEFAULT_BRANDING_LOGO : cleaned;
};
const resolveBrandingFavicon = (value: unknown): string => {
  const cleaned = typeof value === 'string' ? value.trim() : '';
  if (!cleaned || cleaned === DEFAULT_BRANDING_LOGO || LEGACY_BRANDING_LOGOS.has(cleaned)) return DEFAULT_BRANDING_FAVICON;
  return cleaned;
};
const resolveSocialImage = (value: unknown): string => {
  const cleaned = typeof value === 'string' ? value.trim() : '';
  if (!cleaned || cleaned === DEFAULT_BRANDING_LOGO || LEGACY_BRANDING_LOGOS.has(cleaned)) return DEFAULT_SOCIAL_IMAGE;
  return cleaned;
};

// Helper to query branding settings
async function getBrandingSettings(): Promise<any> {
  const connectionString = process.env.DATABASE_URL;
  const defaultSettings = {
    businessName: 'AL ZOAL Enterprise',
    businessLogo: DEFAULT_BRANDING_LOGO,
    favicon: DEFAULT_BRANDING_FAVICON,
    address: 'Abu Bakr As Siddiq Rd, Almuallimeen, Al Hofuf 36361, Saudi Arabia',
    email: 'alzoal3003@gmail.com',
    phone: '+966 56 769 9315',
    instagram: 'https://instagram.com/alzoal',
    twitter: 'https://twitter.com/alzoal',
    website: ''
  };

  if (!connectionString) {
    return defaultSettings;
  }

  const client = new Client({
    connectionString,
    ssl: pgSslOptions()
  });

  try {
    await client.connect();
    const result = await client.query('SELECT * FROM branding_settings WHERE id = 1 LIMIT 1');
    if (result.rows.length > 0) {
      const row = result.rows[0];
      return {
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
    }
  } catch (err: any) {
    console.warn('⚠️ Server SEO: Error fetching branding settings, using defaults:', err.message || err);
  } finally {
    try {
      await client.end();
    } catch (e) {}
  }

  return defaultSettings;
}

// Helper to query the authoritative product catalog
async function getProducts(): Promise<any[]> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    return [];
  }

  const client = new Client({
    connectionString,
    ssl: pgSslOptions()
  });

  try {
    await client.connect();
    const result = await client.query('SELECT * FROM zoal_products WHERE is_active = true ORDER BY created_at DESC');
    if (result.rows.length > 0) {
      return result.rows;
    }
  } catch (err: any) {
    console.warn('⚠️ Server SEO: Error fetching authoritative products from DB; product metadata will be omitted:', err.message || err);
  } finally {
    try {
      await client.end();
    } catch (e) {}
  }

  return [];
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

// Main automatic SEO generation function using Gemini with standard fallbacks
export async function generateSEOMetadata(pathUrl: string, query: Record<string, any>, host: string): Promise<any> {
  const brandSettings = await getBrandingSettings();
  const brandName = brandSettings.businessName.split(' ')[0];
  const baseUrl = `https://${host}`;
  const explicitLang = String(query.lang || query.hl || '').trim().toLowerCase();
  const isAr = explicitLang === 'ar' ? true : explicitLang === 'en' ? false : getLanguageFromPath(pathUrl) === 'ar';
  const lang: 'ar' | 'en' = isAr ? 'ar' : 'en';
  const normalizedPath = stripLanguagePrefix(pathUrl) || '/';
  const localizeHref = (href: string): string => {
    if (!isAr || typeof href !== 'string' || !href.startsWith(baseUrl)) return href;
    const rest = href.slice(baseUrl.length) || '/';
    return `${baseUrl}${localizedPath(rest, 'ar')}`;
  };
  let canonicalUrl = `${baseUrl}${localizedPath(normalizedPath, lang)}`;

  // Default values
  let seoTitle = `${brandSettings.businessName} | Premium Coffee, Pastry, Couture, & Sandstone Accessories`;
  let seoDesc = `${brandSettings.businessName} is a premium Saudi brand based in Al Hofuf, offering curated specialty coffee, exquisite couture (Royal Sovereign Bisht Thobes), custom Al-Ula ghutras, and luxury sandstone homeware accessories.`;
  let seoKeywords = `${brandName.toLowerCase()}, luxury saudi fashion, specialty coffee hofuf, royal bisht, saudi couture, sandstone accessories, al-ahsa fashion`;
  let ogType = 'website';
  let ogImage = resolveSocialImage(brandSettings.businessLogo);
  let robots = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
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
  const isProductPage = normalizedPath.includes('/product/') || query.product;
  const isCategoryPage = normalizedPath.includes('/category/') || query.category;
  const isCollectionPage = normalizedPath.includes('/collection/') || query.collection;
  const isBlogPage = normalizedPath.includes('/blog/') || query.post || (normalizedPath === '/blog' && query.id);

  if (isProductPage) {
    const products = await getProducts();
    // Extract product ID
    let prodId = query.product || '';
    if (!prodId && normalizedPath.includes('/product/')) {
      prodId = normalizedPath.split('/product/')[1]?.split('?')[0];
    }
    
    const product = products.find(p => p.id === prodId || friendlyToUUID(p.id) === prodId);
    
    if (product) {
      // Create static fallback title and desc
      seoTitle = `${product.name} | ${brandSettings.businessName} Luxury Selection`;
      seoDesc = product.description || `${product.name} - Curated luxury accessory designed meticulously at Al Hofuf house of excellence.`;
      seoKeywords = `${product.name.toLowerCase()}, ${product.category}, ${brandName.toLowerCase()}, luxury saudi`;
      ogType = 'product';
      if (product.images && product.images.length > 0) {
        ogImage = product.images[0];
      }

      // Try automatic SEO generation using Gemini AI
      
      // Build Schema.org Product (JSON-LD)
      productSchema = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        '@id': `${baseUrl}/store?product=${product.id}#product`,
        'name': product.name,
        'image': product.images ? product.images.map(img => img.startsWith('http') ? img : `${baseUrl}${img}`) : [ogImage],
        'description': product.description || seoDesc,
        'sku': `ZOAL-${product.id.toUpperCase()}`,
        'brand': {
          '@type': 'Brand',
          'name': brandName
        },
        'offers': {
          '@type': 'Offer',
          'url': `${baseUrl}/store?product=${product.id}`,
          'priceCurrency': brandSettings.currency || 'SAR',
          'price': (Number(product.price) || 0).toFixed(2),
          'priceValidUntil': '2030-12-31',
          'availability': product.inventory > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
          'itemCondition': 'https://schema.org/NewCondition',
          'seller': {
            '@type': 'Organization',
            'name': brandSettings.businessName
          }
        },
        'aggregateRating': product.rating ? {
          '@type': 'AggregateRating',
          'ratingValue': product.rating.toString(),
          'reviewCount': product.reviews ? Math.max(product.reviews.length, 5).toString() : '5',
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
    }
  } else if (isCategoryPage) {
    let catId = query.category || '';
    if (!catId && normalizedPath.includes('/category/')) {
      catId = normalizedPath.split('/category/')[1]?.split('?')[0];
    }
    const info = CATEGORY_SEO_INFO[catId] || CATEGORY_SEO_INFO['coffee'];
    seoTitle = `${info.title} | ${brandSettings.businessName}`;
    seoDesc = info.desc;
    seoKeywords = `${info.keywords}, ${seoKeywords}`;

    // Try automatic SEO generation using Gemini AI for category page
    
    breadcrumbs.push({
      '@type': 'ListItem',
      'position': 2,
      'name': catId.toUpperCase(),
      'item': `${baseUrl}/store?category=${catId}`
    });
  } else if (isCollectionPage) {
    let collectionName = query.collection || '';
    if (!collectionName && normalizedPath.includes('/collection/')) {
      collectionName = decodeURIComponent(normalizedPath.split('/collection/')[1]?.split('?')[0]);
    }
    const info = COLLECTION_SEO_INFO[collectionName] || {
      title: `${collectionName} Curated Collection | ${brandSettings.businessName}`,
      desc: `A special curated enterprise selection of ${collectionName} products of exceptional craft.`,
      keywords: `${collectionName.toLowerCase()}, special collections, luxury saudi`
    };
    seoTitle = info.title;
    seoDesc = info.desc;
    seoKeywords = `${info.keywords}, ${seoKeywords}`;

    // Gemini generation for dynamic collection
    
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
    if (!blogId && normalizedPath.includes('/blog/')) {
      blogId = normalizedPath.split('/blog/')[1]?.split('?')[0];
    }
    
    let dbArticle: any = null;
    if (blogId) {
      const supabase = getSupabaseClient();
      if (supabase) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(blogId);
        const field = isUuid ? 'id' : 'slug';
        const { data } = await supabase
          .from('zoal_blog_posts')
          .select('*, zoal_blog_authors(*)')
          .eq(field, blogId)
          .eq('status', 'published')
          .maybeSingle();
        if (data) dbArticle = data;
      }
    }

    const article = dbArticle || ARTICLES.find(art => art.id === blogId);
    if (article) {
      const activeTitle = (isAr && article.title_ar) ? article.title_ar : (article.title || '');
      const activeExcerpt = (isAr && article.excerpt_ar) ? article.excerpt_ar : (article.excerpt || article.content?.slice(0, 150) || '');

      seoTitle = `${activeTitle} | ${brandSettings.businessName} Blog`;
      if (activeExcerpt) seoDesc = activeExcerpt;
      seoKeywords = `${activeTitle.toLowerCase()}, blog, ${seoKeywords}`;
      if (article.featured_image || article.image) ogImage = article.featured_image || article.image;
      ogType = 'article';
      if (article.canonical_url) {
        canonicalUrl = article.canonical_url;
      } else {
        canonicalUrl = `${baseUrl}${localizedPath(`/blog/${article.slug || article.id}`, lang)}`;
      }

      // Gemini generation for dynamic blog article if needed
      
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
        'item': canonicalUrl
      });
    } else {
      seoTitle = isAr 
        ? `مدونة زُؤَال | أصالة الأحساء ورؤى الفخامة`
        : `Al-Ahsa Chronicles & Luxury Insights | ${brandSettings.businessName} Blog`;
      seoDesc = isAr
        ? `مقالات حصرية في بروتوكولات القهوة السعودية، فن خياطة الزري الألماني، والتصاميم التراثية الفاخرة.`
        : `Read stories on saudi coffee protocols, the artistry of German gold wire zari sewing, Al-Ahsa architectural details, and seasonal designer launches.`;
      canonicalUrl = `${baseUrl}${localizedPath('/blog', lang)}`;
      breadcrumbs.push({
        '@type': 'ListItem',
        'position': 2,
        'name': 'Blog',
        'item': `${baseUrl}/blog`
      });
    }
  } else {
    // Static Routes Mapping
    switch (normalizedPath) {
      case '/':
      case '/home':
        seoTitle = `${brandName} | Bespoke Saudi Couture, Speciality Coffee & Homeware`;
        break;
      case '/store':
        seoTitle = `The Royal Store | ${brandName} Sovereign Catalog`;
        seoDesc = `Acquire our premier collection of Royal Sovereign Bisht Thobes, bespoke Cashmere Al-Ula Ghutras, Sovereign Ivory Sandals, and pure Dehn El-Oud Concentrates.`;
        seoKeywords = `royal thobe store, buy bisht online, buy saudi ghutra, dehn el oud, luxury saudi sandals`;
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Store', 'item': `${baseUrl}/store` });
        break;
      case '/portfolio':
        seoTitle = `The Sovereign Portfolio | ${brandName} Couture Craftsmanship`;
        seoDesc = `A visual showcase of ${brandName} craftsmanship. Explore our gold-thread zari embroidery, tailored collars, and the premium textiles crafted at our Al Hofuf house.`;
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Portfolio', 'item': `${baseUrl}/portfolio` });
        break;
      case '/about':
        seoTitle = `Our Heritage | The House of ${brandName}`;
        seoDesc = `Discover the legacy of ${brandName}. Blending the deep heritage of Al-Ahsa bisht sewers with contemporary specialty coffee and homeware designs.`;
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'About Us', 'item': `${baseUrl}/about` });
        break;
      case '/branches':
        seoTitle = `Imperial Locations & Branches | ${brandName}`;
        seoDesc = `Visit our physical luxury boutiques in Al Hofuf, Dammam, and Riyadh. Experience personal tailored consultations, premium single-origin coffee tastings, and exclusive product launches.`;
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Branches', 'item': `${baseUrl}/branches` });
        break;
      case '/blog':
        seoTitle = `Al-Ahsa Chronicles & Luxury Insights | ${brandName} Blog`;
        seoDesc = `Read stories on saudi coffee protocols, the artistry of German gold wire zari sewing, Al-Ahsa architectural details, and seasonal designer launches.`;
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Blog', 'item': `${baseUrl}/blog` });
        break;
      case '/contact':
        seoTitle = `Private Inquiries & Concierge Service | ${brandName}`;
        seoDesc = `Initiate a secure line of contact with ${brandName} masters for custom bespoke fittings, event bookings, bulk corporate coffee orders, or feedback.`;
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Contact', 'item': `${baseUrl}/contact` });
        break;
      case '/faq':
        seoTitle = `Frequently Asked Questions | ${brandName} Support`;
        seoDesc = `Find clear guidelines on bespoke dimensions, regional express shipping, courier tracking, and premium gold-plated bisht dry-clean parameters.`;
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'FAQ', 'item': `${baseUrl}/faq` });
        break;
      case '/privacy-policy':
        seoTitle = `Privacy Policy | ${brandSettings.businessName}`;
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Privacy Policy', 'item': `${baseUrl}/privacy-policy` });
        break;
      case '/terms-and-conditions':
        seoTitle = `Terms and Conditions | ${brandSettings.businessName}`;
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Terms & Conditions', 'item': `${baseUrl}/terms-and-conditions` });
        break;
      case '/shipping-policy':
        seoTitle = `Shipping Policy | ${brandSettings.businessName}`;
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Shipping Policy', 'item': `${baseUrl}/shipping-policy` });
        break;
      case '/return-refund-policy':
        seoTitle = `Return and Refund Policy | ${brandSettings.businessName}`;
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Return Policy', 'item': `${baseUrl}/return-refund-policy` });
        break;
      case '/cookie-policy':
        seoTitle = `Cookie Policy | ${brandSettings.businessName}`;
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Cookie Policy', 'item': `${baseUrl}/cookie-policy` });
        break;
      case '/track-order':
        seoTitle = `Order Dispatch Tracker | ${brandName} Logistics`;
        breadcrumbs.push({ '@type': 'ListItem', 'position': 2, 'name': 'Track Order', 'item': `${baseUrl}/track-order` });
        break;
      case '/dashboard':
      case '/admin':
        seoTitle = `Portal | ${brandSettings.businessName}`;
        robots = 'noindex, nofollow'; // Secure portals should not be indexed!
        break;
    }
  }

  if (productSchema) {
    productSchema['@id'] = localizeHref(productSchema['@id']);
    if (productSchema.offers?.url) productSchema.offers.url = localizeHref(productSchema.offers.url);
  }
  const localizedBreadcrumbs = breadcrumbs.map((crumb: any) => ({ ...crumb, item: localizeHref(crumb.item) }));

  // Pre-bake fully built response object
  const seoResult = {
    title: seoTitle,
    description: seoDesc,
    keywords: seoKeywords,
    canonical: canonicalUrl,
    robots: robots,
    ogType: ogType,
    ogImage: ogImage.startsWith('http') ? ogImage : `${baseUrl}${ogImage}`,
    businessName: brandSettings.businessName,
    breadcrumbs: localizedBreadcrumbs,
    productSchema: productSchema,
    brandSettings: brandSettings,
    lang
  };

  // Save to cache
  seoCache.set(cacheKey, seoResult);

  return seoResult;
}

// Injects the fully rendered Server SEO metadata into index.html head
export async function injectServerSEO(htmlTemplate: string, req: any): Promise<string> {
  const host = req.get('host') || 'alzoal.com';
  const pathUrl = req.path;
  const seo = await generateSEOMetadata(pathUrl, req.query, host);

  // 1. Alternate language URL definitions: /page and /ar/page.
  const normalizedPath = stripLanguagePrefix(pathUrl) || '/';
  const productParam = req.query?.product ? `product=${encodeURIComponent(String(req.query.product))}` : '';
  const cleanQuery = productParam ? `?${productParam}` : '';
  const altLangAr = `https://${host}${localizedPath(normalizedPath, 'ar')}${cleanQuery}`;
  const altLangEn = `https://${host}${localizedPath(normalizedPath, 'en')}${cleanQuery}`;
  const altLangDefault = altLangEn;

  const alternateLanguagesTags = `
    <link rel="alternate" hreflang="ar" href="${altLangAr}" />
    <link rel="alternate" hreflang="en" href="${altLangEn}" />
    <link rel="alternate" hreflang="x-default" href="${altLangDefault}" />
  `;

  // 2. Structured JSON-LD Organization Schema
  const organizationSchema = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `https://${host}/#organization`,
    'name': seo.brandSettings.businessName,
    'url': seo.brandSettings.website || `https://${host}`,
    'logo': {
      '@type': 'ImageObject',
      'url': seo.brandSettings.businessLogo.startsWith('http') ? seo.brandSettings.businessLogo : `https://${host}${seo.brandSettings.businessLogo}`
    },
    'contactPoint': {
      '@type': 'ContactPoint',
      'telephone': seo.brandSettings.phone,
      'contactType': 'customer support',
      'areaServed': 'SA',
      'availableLanguage': ['Arabic', 'English']
    },
    'sameAs': [
      'https://instagram.com/alzoal',
      'https://wa.me/966567699315'
    ]
  };

  // 3. Structured JSON-LD Breadcrumbs
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    '@id': `https://${host}/#breadcrumb`,
    'itemListElement': seo.breadcrumbs
  };

  const jsonLdScripts = `
    <script type="application/ld+json">${JSON.stringify(organizationSchema)}</script>
    <script type="application/ld+json">${JSON.stringify(breadcrumbSchema)}</script>
    ${seo.productSchema ? `<script type="application/ld+json" id="schema-product">${JSON.stringify(seo.productSchema)}</script>` : ''}
  `;

  // 4. Assemble the server-rendered tags block
  const seoTagsBlock = `
    <!-- Enterprise Server-Side Rendered SEO -->
    <title>${seo.title}</title>
    <meta name="description" content="${seo.description}" />
    <meta name="keywords" content="${seo.keywords}" />
    <meta name="robots" content="${seo.robots}" />
    <link rel="canonical" href="${seo.canonical}" />
    ${alternateLanguagesTags}

    <!-- OpenGraph Server-Side Tags -->
    <meta property="og:type" content="${seo.ogType}" />
    <meta property="og:title" content="${seo.title}" />
    <meta property="og:description" content="${seo.description}" />
    <meta property="og:url" content="${seo.canonical}" />
    <meta property="og:image" content="${seo.ogImage}" />
    <meta property="og:site_name" content="${seo.businessName}" />

    <!-- Twitter Cards Server-Side Tags -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${seo.title}" />
    <meta name="twitter:description" content="${seo.description}" />
    <meta name="twitter:image" content="${seo.ogImage}" />

    <!-- JSON-LD Rich Snippets Schemas -->
    ${jsonLdScripts}
  `;

  // Now, dynamically clean existing title and meta tags from index.html template and inject our tags
  let cleanedHtml = htmlTemplate;

  // Remove existing title tag
  cleanedHtml = cleanedHtml.replace(/<title>[\s\S]*?<\/title>/gi, '');

  // Remove existing metadata keywords, description, robots and canonical tag if they exist
  cleanedHtml = cleanedHtml.replace(/<meta[^>]*?name=["']description["'][^>]*?>/gi, '');
  cleanedHtml = cleanedHtml.replace(/<meta[^>]*?name=["']keywords["'][^>]*?>/gi, '');
  cleanedHtml = cleanedHtml.replace(/<meta[^>]*?name=["']robots["'][^>]*?>/gi, '');
  cleanedHtml = cleanedHtml.replace(/<link[^>]*?rel=["']canonical["'][^>]*?>/gi, '');

  // Remove existing OpenGraph tags
  cleanedHtml = cleanedHtml.replace(/<meta[^>]*?property=["']og:[^>]*?["'][^>]*?>/gi, '');

  // Remove existing Twitter tags
  cleanedHtml = cleanedHtml.replace(/<meta[^>]*?name=["']twitter:[^>]*?["'][^>]*?>/gi, '');

  // Inject our custom SEO block into the <head> segment
  cleanedHtml = cleanedHtml.replace('<head>', `<head>${seoTagsBlock}`);

  return cleanedHtml;
}
