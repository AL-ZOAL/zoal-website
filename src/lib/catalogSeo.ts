import { getCatalogKind, stripQaNameNoise } from './productCatalogEnrichment';

/**
 * Deterministic, category-aware bilingual SEO builder for catalog products.
 *
 * The builder never invents brands, materials, origins, prices or ratings. It
 * only combines reviewed product copy with truthful category, local and scope
 * terms. Products in the three expansion categories are discoverable beyond
 * Al Hofuf; delivery claims stay tied to the actual category policy.
 */

export type CatalogSeoScope = 'local_and_diaspora' | 'national_gcc_expanded';

export type CatalogSeoCategoryId =
  | 'thobes-mens-wear'
  | 'premium-collections'
  | 'bakery-snacks'
  | 'coffee-house'
  | 'market-grocery'
  | 'cosmetics-care'
  | 'general-catalog';

export interface CatalogSeoInput {
  groupId?: string;
  category?: string;
  kind?: string;
  nameEn?: string;
  nameAr?: string;
  titleEn?: string;
  titleAr?: string;
  descriptionEn?: string;
  descriptionAr?: string;
  shortDescriptionEn?: string;
  shortDescriptionAr?: string;
  images?: string[];
  imageCount?: number;
}

export interface CatalogSeoOutput {
  category: CatalogSeoCategoryId;
  category_label_en: string;
  category_label_ar: string;
  scope: CatalogSeoScope;
  seo_title_en: string;
  seo_title_ar: string;
  meta_description_en: string;
  meta_description_ar: string;
  seo_keywords_en: string;
  seo_keywords_ar: string;
  image_alt_en: string;
  image_alt_ar: string;
  image_alts_en: string[];
  image_alts_ar: string[];
}

export const NATIONAL_GCC_CATEGORIES: CatalogSeoCategoryId[] = [
  'thobes-mens-wear',
  'premium-collections',
  'bakery-snacks'
];

export const CATEGORY_LABELS: Record<CatalogSeoCategoryId, { en: string; ar: string }> = {
  'thobes-mens-wear': { en: "Thobes & Men's Wear", ar: 'الثياب والملابس الرجالية' },
  'premium-collections': { en: 'Premium Collections', ar: 'مجموعات مختارة' },
  'bakery-snacks': { en: 'Bakery & Snacks', ar: 'المخبوزات والوجبات الخفيفة' },
  'coffee-house': { en: 'Coffee House', ar: 'بيت القهوة' },
  'market-grocery': { en: 'Grocery & Market', ar: 'البقالة والسوق' },
  'cosmetics-care': { en: 'Beauty & Personal Care', ar: 'العناية والجمال' },
  'general-catalog': { en: 'ZOAL Catalog', ar: 'منتجات زول' }
};

const TITLE_MAX = 65;
const META_MAX = 160;
const KEYWORDS_MAX = 12;

const QA_NOISE_PATTERN = /\s*\((?:[^()]*(?:brand|label|unverified|unclear|unreadable|mixed photos|multi-product|multi-bottle|second set|includes duplicate|copy|photos?|variant|mark)[^()]*)\)/gi;

// Reviewed Arabic copy for the published static catalog, which stores only
// English product fields. The wording mirrors the existing English copy.
const STATIC_PRODUCT_ARABIC_COPY: Record<string, { nameAr: string; shortAr: string }> = {
  'zoal royal saffron gold latte': { nameAr: 'لاتيه زول الملكي بالزعفران', shortAr: 'أرابيكا مختصة بخلطة الختم الذهبي التقليدية.' },
  'obsidian velvet cold brew': { nameAr: 'القهوة الباردة أوبسيديان فيلفيت', shortAr: 'قهوة باردة منقوعة 24 ساعة تحت ضغط النيتروجين.' },
  'zoal taif rose saffron tea': { nameAr: 'شاي زول بالورد الطائفي والزعفران', shortAr: 'مشروب أعشاب عضوي لضيافة راقية.' },
  'premium house traditional hoboz bread': { nameAr: 'خبز الهبوز التقليدي من بيت بريميوم', shortAr: 'يُخبز طازجاً يومياً على مواقد حجرية بالحطب.' },
  'golden saffron ghoriba biscuits': { nameAr: 'غريبة الزعفران الذهبية', shortAr: 'حلوى تراثية مميزة مخبوزة بالسمن الفاخر.' },
  'spiced savory sudanese sambuxas': { nameAr: 'سمبوكس سوداني محمّص بالتوابل', shortAr: 'وجبة خفيفة مقرمشة تُقلى على دفعات صغيرة.' },
  'heritage organic karkadeh flowers': { nameAr: 'زهور الكركديه العضوية التراثية', shortAr: 'زهور كركديه سودانية طبيعية 100%.' },
  'premium hashab gum arabic elixir': { nameAr: 'صمغ عربي هشاب فاخر', shortAr: 'صمغ طبيعي فاخر بجودة عالية.' },
  'imported authentic sudanese toob': { nameAr: 'ثوب سوداني مستورد أصيل', shortAr: 'أزياء نسائية سودانية خالدة للمناسبات الرسمية.' },
  'royal silk abaya & accessories suite': { nameAr: 'عباية حريرية ملكية مع إكسسوارات', shortAr: 'أزياء محتشمة راقية بنسيج هندسي أنيق.' },
  'luxury sudanese white thobe': { nameAr: 'ثوب سوداني أبيض فاخر', shortAr: 'ثوب أبيض كلاسيكي بقصة أنيقة وتشطيب راقٍ.' },
  "modern heritage men's thobe": { nameAr: 'ثوب رجالي تراثي عصري', shortAr: 'قصة تقليدية بلمسة عصرية وخطوط واضحة.' }
};

function cleanText(value: unknown): string {
  let text = String(value ?? '').replace(/\s+/g, ' ').trim();
  text = stripQaNameNoise(text);
  text = text.replace(QA_NOISE_PATTERN, ' ');
  text = text.replace(/\s*\(second set\)/gi, ' ').replace(/\s*\[[^\]]*(?:brand|unverified|unreadable|copy)[^\]]*\]/gi, ' ');
  text = text.replace(/\s*[-–—]?\s*Copy(?:\s*[-–—]?\s*\(?\d+\)?)?/gi, ' ');
  return text.replace(/\s+/g, ' ').replace(/[\s,;:–-]+$/, '').trim();
}

function truncateAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  if (max <= 1) return text.slice(0, Math.max(0, max));
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  const base = lastSpace > max * 0.45 ? cut.slice(0, lastSpace) : cut;
  return `${base.replace(/[\s,;:–-]+$/, '')}…`;
}

function fitTitle(base: string, suffixes: string[], max: number): string {
  const cleanBase = cleanText(base);
  for (const suffix of suffixes) {
    const candidate = `${cleanBase}${suffix}`;
    if (candidate.length <= max) return candidate;
  }
  const shortestSuffix = suffixes[suffixes.length - 1] || '';
  const room = max - shortestSuffix.length;
  if (room >= 10) {
    return `${truncateAtWord(cleanBase, room)}${shortestSuffix}`;
  }
  return truncateAtWord(cleanBase, max);
}

function fitMeta(base: string, cta: string, shortCta: string, max: number): string {
  const cleanBase = cleanText(base).replace(/[.\s]+$/, '');
  const tryCta = (value: string) => {
    const cleanCta = cleanText(value);
    const full = cleanBase ? `${cleanBase}. ${cleanCta}` : cleanCta;
    if (full.length <= max) return { text: full, fitsBase: true };
    const ctaRoom = max - cleanCta.length - 2;
    if (cleanBase && ctaRoom >= 45) {
      const shortened = truncateAtWord(cleanBase, ctaRoom);
      const joiner = shortened.endsWith('…') ? ' ' : '. ';
      return { text: `${shortened}${joiner}${cleanCta}`, fitsBase: false, room: ctaRoom };
    }
    return { text: truncateAtWord(full, max), fitsBase: false, room: ctaRoom };
  };
  const primary = tryCta(cta);
  if (primary.fitsBase) return primary.text;
  const fallback = tryCta(shortCta);
  // Prefer keeping the full value proposition and using the short CTA over cutting the base copy.
  if (fallback.fitsBase) return fallback.text;
  if ((primary.room ?? 0) >= 60) return primary.text;
  return fallback.text.length > primary.text.length ? primary.text : fallback.text;
}

function uniqueKeywords(items: string[]): string {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const keyword = cleanText(item);
    if (!keyword) continue;
    const key = keyword.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(keyword);
    if (result.length >= KEYWORDS_MAX) break;
  }
  return result.join(', ');
}

function includesAny(value: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(value));
}

/**
 * Maps existing store categories, import categories and reviewed catalog kinds
 * to the SEO category vocabulary used by this builder.
 */
export function resolveSeoCategory(
  rawCategory: string | undefined,
  kind: string | undefined,
  nameEn: string
): CatalogSeoCategoryId {
  const raw = String(rawCategory || '').trim().toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ');
  const normalizedKind = String(kind || '').trim().toLowerCase();
  const name = String(nameEn || '').toLowerCase();

  if (['thobes', 'thobes-mens-wear', "thobes & men's wear", "men's wear", 'menswear'].includes(raw)) {
    return 'thobes-mens-wear';
  }
  if (['bakery', 'bakery-snacks', 'bakery & snacks', 'bakery heritage', 'snacks'].includes(raw)) {
    return 'bakery-snacks';
  }
  if (['coffee', 'coffee-house', 'coffee house', 'coffee & drinks', 'cafe'].includes(raw)) {
    return 'coffee-house';
  }
  if (['cosmetics-care', 'cosmetics', 'beauty', 'beauty & personal care', 'care', 'skincare'].includes(raw)) {
    return 'cosmetics-care';
  }

  if (['shirt', 'footwear'].includes(normalizedKind)) return 'thobes-mens-wear';
  if (['fragrance', 'watch', 'scarf'].includes(normalizedKind)) return 'premium-collections';
  if (['beauty', 'soap'].includes(normalizedKind)) return 'cosmetics-care';
  if (normalizedKind === 'food') return 'market-grocery';

  if (['market', 'market-grocery', 'grocery', 'grocery & market', 'grocery & sudanese market'].includes(raw)) {
    return 'market-grocery';
  }

  if (includesAny(name, [/sandal|shoe|sneaker|loafer|mule|flip-flop|slipper|thobe|thawb|shirt|polo|trouser|menswear/])) {
    return 'thobes-mens-wear';
  }
  if (includesAny(name, [/attar|perfume|cologne|fragrance|watch|scarf|shawl|abaya|toob|dress|jewel|gift/])) {
    return 'premium-collections';
  }
  if (includesAny(name, [/soap|cream|lotion|hair|skin|beauty|serum|ointment|gel|pomade|lotion/])) {
    return 'cosmetics-care';
  }
  // Fashion is the legacy catch-all import category, so classify by item first.
  if (['premium-collections', 'premium collections', 'premium', 'fashion'].includes(raw)) {
    return 'premium-collections';
  }
  if (includesAny(name, [/bread|biscuit|bakery|snack|samosa|sambuxa|ghoriba|hoboz|cake|pastry/])) {
    return 'bakery-snacks';
  }
  if (includesAny(name, [/coffee|latte|espresso|cold brew|tea/])) {
    return 'coffee-house';
  }
  if (includesAny(name, [/food|pouch|grocery|spice|hibiscus|karkadeh|gum arabic/])) {
    return 'market-grocery';
  }
  return 'general-catalog';
}

interface CategoryCopy {
  enSuffixes: string[];
  arSuffixes: string[];
  enCta: string;
  arCta: string;
  enCtaShort: string;
  arCtaShort: string;
  enKeywords: string[];
  arKeywords: string[];
}

function categoryCopy(category: CatalogSeoCategoryId, scope: CatalogSeoScope): CategoryCopy {
  const localSuffixesEn = [' | ZOAL Al Hofuf', ' | ZOAL'];
  const localSuffixesAr = [' | زول الهفوف', ' | زول'];
  const nationalSuffixesEn = [' | ZOAL Saudi Arabia', ' | ZOAL KSA', ' | ZOAL'];
  const nationalSuffixesAr = [' | زول السعودية', ' | زول GCC', ' | زول'];

  switch (category) {
    case 'thobes-mens-wear':
      return {
        enSuffixes: nationalSuffixesEn,
        arSuffixes: nationalSuffixesAr,
        enCta: "Shop menswear at ZOAL in Al Hofuf; serving Saudi Arabia and GCC.",
        arCta: 'تسوّق ملابس رجالية من زول في الهفوف، وخدمة السعودية ودول الخليج.',
        enCtaShort: 'Shop menswear at ZOAL in Al Hofuf, KSA & GCC.',
        arCtaShort: 'تسوّق ملابس رجالية من زول في الهفوف.',
        enKeywords: ['menswear Saudi Arabia', 'thobes GCC', 'shirts and footwear KSA', 'Al Hofuf', 'Saudi Arabia', 'GCC'],
        arKeywords: ['ثوب رجالي', 'ملابس رجالية', 'أحذية', 'السعودية', 'دول الخليج', 'الهفوف']
      };
    case 'premium-collections':
      return {
        enSuffixes: nationalSuffixesEn,
        arSuffixes: nationalSuffixesAr,
        enCta: 'Explore curated picks at ZOAL in Al Hofuf; Saudi Arabia and GCC.',
        arCta: 'اكتشف مختارات زول في الهفوف، وخدمة السعودية ودول الخليج.',
        enCtaShort: 'Explore curated picks at ZOAL, KSA & GCC.',
        arCtaShort: 'اكتشف مختارات زول في الهفوف.',
        enKeywords: ['premium collections KSA', 'curated gifts Saudi Arabia', 'heritage lifestyle GCC', 'Al Hofuf', 'Saudi Arabia', 'GCC'],
        arKeywords: ['مجموعات فاخرة', 'هدايا مختارة', 'السعودية والخليج', 'الهفوف', 'السعودية', 'دول الخليج']
      };
    case 'bakery-snacks':
      return {
        enSuffixes: nationalSuffixesEn,
        arSuffixes: nationalSuffixesAr,
        // Bakery is pickup/local delivery only; the GCC scope is discovery, not a shipping claim.
        enCta: 'Order at ZOAL in Al Hofuf for pickup or local delivery; KSA & GCC menu.',
        arCta: 'اطلب من زول في الهفوف للاستلام أو التوصيل المحلي، واكتشف القائمة للسعودية والخليج.',
        enCtaShort: 'Order at ZOAL in Al Hofuf for pickup or local delivery.',
        arCtaShort: 'اطلب من زول في الهفوف للاستلام أو التوصيل المحلي.',
        enKeywords: ['Sudanese bakery', 'bakery Saudi Arabia', 'snacks GCC', 'specialty treats KSA', 'Al Hofuf', 'Saudi Arabia', 'GCC'],
        arKeywords: ['مخبوزات سودانية', 'مخبوزات السعودية', 'وجبات خفيفة', 'حلويات', 'الهفوف', 'السعودية', 'دول الخليج']
      };
    case 'coffee-house':
      return {
        enSuffixes: localSuffixesEn,
        arSuffixes: localSuffixesAr,
        enCta: 'Visit ZOAL Coffee House in Al Hofuf for local pickup or delivery.',
        arCta: 'زر بيت القهوة زول في الهفوف للاستلام أو التوصيل المحلي.',
        enCtaShort: 'Visit ZOAL Coffee House in Al Hofuf.',
        arCtaShort: 'زر بيت القهوة زول في الهفوف.',
        enKeywords: ['specialty coffee Al Hofuf', 'coffee house Al Hofuf', 'Al Ahsa', 'Dammam', 'Eastern Province'],
        arKeywords: ['قهوة مختصة', 'مقهى الهفوف', 'الأحساء', 'الدمام', 'المنطقة الشرقية']
      };
    case 'market-grocery':
      return {
        enSuffixes: localSuffixesEn,
        arSuffixes: localSuffixesAr,
        enCta: 'Shop Sudanese products at ZOAL, serving Al Hofuf, Al Ahsa, Dammam and Sudanese families in KSA.',
        arCta: 'تسوّق المنتجات السودانية من زول، خدمة الهفوف والأحساء والدمام والجالية السودانية في السعودية.',
        enCtaShort: 'Shop Sudanese products at ZOAL in Al Hofuf.',
        arCtaShort: 'تسوّق المنتجات السودانية من زول في الهفوف.',
        enKeywords: ['Sudanese grocery Al Hofuf', 'Sudanese market KSA', 'Sudanese products KSA', 'Sudanese community KSA', 'Al Hofuf', 'Al Ahsa', 'Dammam', 'Eastern Province'],
        arKeywords: ['بقالة سودانية', 'سوق سوداني', 'منتجات سودانية', 'الجالية السودانية', 'الهفوف', 'الأحساء', 'الدمام', 'المنطقة الشرقية']
      };
    case 'cosmetics-care':
      return {
        enSuffixes: localSuffixesEn,
        arSuffixes: localSuffixesAr,
        enCta: 'Shop Sudanese products at ZOAL, serving Al Hofuf, Al Ahsa, Dammam and Sudanese families in KSA.',
        arCta: 'تسوّق منتجات العناية من زول، خدمة الهفوف والأحساء والدمام والجالية السودانية في السعودية.',
        enCtaShort: 'Shop Sudanese products at ZOAL in Al Hofuf.',
        arCtaShort: 'تسوّق منتجات العناية من زول في الهفوف.',
        enKeywords: ['skincare Al Hofuf', 'hair care Al Ahsa', 'beauty products Dammam', 'Sudanese products KSA', 'Sudanese community KSA', 'Al Hofuf', 'Al Ahsa', 'Dammam', 'Eastern Province'],
        arKeywords: ['عناية بالبشرة', 'عناية بالشعر', 'منتجات سودانية', 'الجالية السودانية', 'الهفوف', 'الأحساء', 'الدمام', 'المنطقة الشرقية']
      };
    default:
      return {
        enSuffixes: localSuffixesEn,
        arSuffixes: localSuffixesAr,
        enCta: 'Browse ZOAL in Al Hofuf, serving Al Ahsa, Dammam and the Eastern Province.',
        arCta: 'تصفّح زول في الهفوف، خدمة الأحساء والدمام والمنطقة الشرقية.',
        enCtaShort: 'Browse ZOAL in Al Hofuf.',
        arCtaShort: 'تصفّح زول في الهفوف.',
        enKeywords: ['Al Hofuf', 'Al Ahsa', 'Dammam', 'Eastern Province'],
        arKeywords: ['الهفوف', 'الأحساء', 'الدمام', 'المنطقة الشرقية']
      };
  }
}

export function buildCatalogSeo(input: CatalogSeoInput): CatalogSeoOutput {
  const nameEn = cleanText(input.nameEn || input.titleEn || 'ZOAL product');
  const reviewedStaticAr = STATIC_PRODUCT_ARABIC_COPY[nameEn.toLowerCase()];
  const nameAr = cleanText(input.nameAr || input.titleAr || reviewedStaticAr?.nameAr || nameEn);
  const baseTitleEn = cleanText(input.titleEn || input.nameEn || nameEn);
  const baseTitleAr = cleanText(input.titleAr || input.nameAr || reviewedStaticAr?.nameAr || nameAr);

  const groupKind = input.groupId ? getCatalogKind(input.groupId, nameEn) : '';
  const kind = input.kind || groupKind || '';
  const category = resolveSeoCategory(input.category, kind || undefined, nameEn);
  const scope: CatalogSeoScope = NATIONAL_GCC_CATEGORIES.includes(category)
    ? 'national_gcc_expanded'
    : 'local_and_diaspora';
  const copy = categoryCopy(category, scope);
  const labels = CATEGORY_LABELS[category];

  const seoTitleEn = fitTitle(baseTitleEn, copy.enSuffixes, TITLE_MAX);
  const seoTitleAr = fitTitle(baseTitleAr, copy.arSuffixes, TITLE_MAX);

  const shortEn = cleanText(input.shortDescriptionEn || input.descriptionEn || nameEn);
  const shortAr = cleanText(input.shortDescriptionAr || input.descriptionAr || reviewedStaticAr?.shortAr || nameAr);
  const metaDescriptionEn = fitMeta(shortEn, copy.enCta, copy.enCtaShort, META_MAX);
  const metaDescriptionAr = fitMeta(shortAr, copy.arCta, copy.arCtaShort, META_MAX);

  const seoKeywordsEn = uniqueKeywords([baseTitleEn, labels.en, ...copy.enKeywords]);
  const seoKeywordsAr = uniqueKeywords([baseTitleAr, labels.ar, ...copy.arKeywords]);

  const explicitImageCount = Array.isArray(input.images) && input.images.length > 0
    ? input.images.length
    : Math.max(1, Number(input.imageCount) || 1);
  const scopeLabelEn = scope === 'national_gcc_expanded' ? 'Saudi Arabia' : 'Al Hofuf';
  const scopeLabelAr = scope === 'national_gcc_expanded' ? 'السعودية' : 'الهفوف';
  const primaryAltEn = cleanText(`${baseTitleEn} at ZOAL ${scopeLabelEn}`);
  const primaryAltAr = cleanText(`${baseTitleAr} في زول ${scopeLabelAr}`);
  const imageAltsEn = Array.from({ length: explicitImageCount }, (_, index) => (
    index === 0 ? primaryAltEn : cleanText(`${baseTitleEn} – view ${index + 1} at ZOAL`)
  ));
  const imageAltsAr = Array.from({ length: explicitImageCount }, (_, index) => (
    index === 0 ? primaryAltAr : cleanText(`${baseTitleAr} – صورة ${index + 1} في زول`)
  ));

  return {
    category,
    category_label_en: labels.en,
    category_label_ar: labels.ar,
    scope,
    seo_title_en: seoTitleEn,
    seo_title_ar: seoTitleAr,
    meta_description_en: metaDescriptionEn,
    meta_description_ar: metaDescriptionAr,
    seo_keywords_en: seoKeywordsEn,
    seo_keywords_ar: seoKeywordsAr,
    image_alt_en: imageAltsEn[0],
    image_alt_ar: imageAltsAr[0],
    image_alts_en: imageAltsEn,
    image_alts_ar: imageAltsAr
  };
}
