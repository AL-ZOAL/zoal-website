import { useEffect } from 'react';
import { Product } from '../types';
import { useBranding } from './BrandingContext';
import { BRANDING, ZOAL_BRANCH, ZOAL_BRANCHES, ZOAL_BRAND, ZOAL_SOCIAL_PROFILES } from '../constants';
import { useTranslation } from 'react-i18next';
import { BlogPost } from '../types/blog';
import { resolveProductImage } from '../imageRegistry';
import { localizedPath } from '../lib/languageUrls';
import { CATEGORY_CONTENT } from '../lib/categoryContent';
import { buildCatalogSeo } from '../lib/catalogSeo';
import { getRegionPage } from '../lib/regionalAvailability';
import type { ContentIssue } from '../lib/contentIssue';

interface SEOProps {
  currentPage: string;
  selectedProduct?: Product | null;
  selectedPost?: BlogPost | null;
  authModalOpen?: boolean;
  authModalView?: 'login' | 'register';
  /** Catalog records already loaded by the app, used for the store ItemList. */
  products?: Product[];
  /** Show not-found or temporary-failure metadata instead of indexable page copy. */
  contentIssue?: ContentIssue | null;
  /** Keep a page out of the index when its main data failed to load. */
  forceNoindex?: boolean;
  /** Active store category filter, so category landing metadata refreshes with navigation. */
  categoryFilter?: string;
}

type Lang = 'en' | 'ar';
type Copy = { en: string; ar: string };

interface PageSeo {
  path: string;
  title: Copy;
  description: Copy;
  label: Copy;
  /** Private or transactional views stay out of the search index. */
  indexable: boolean;
  ogType?: 'website' | 'article' | 'product';
}

const PAGE_SEO: Record<string, PageSeo> = {
  home: {
    path: '/',
    title: {
      en: 'ZOAL | زول | Al Hofuf Coffee, Bakery, Thobes & Fashion',
      ar: 'ZOAL | زول الهفوف | قهوة مختصة ومخبوزات وثياب وأزياء'
    },
    description: {
      en: 'Visit ZOAL in Al Hofuf for specialty coffee, fresh bakery and snacks, Sudanese thobes, abayas, fashion and grocery essentials. Find our flagship lounge.',
      ar: 'زر زول في الهفوف للقهوة المختصة والمخبوزات الطازجة والثياب السودانية والعبايات والأزياء والبقالة. تعرّف على موقع الفرع وأوقات العمل والاتجاهات.'
    },
    label: { en: 'Home', ar: 'الرئيسية' },
    indexable: true
  },
  store: {
    path: '/store',
    title: { en: 'Shop All Collections in Al Hofuf | ZOAL Store', ar: 'تسوق جميع المجموعات | متجر زول بالهفوف' },
    description: {
      en: 'Shop ZOAL thobes, abayas, specialty coffee, bakery and Sudanese market essentials. Filter by category, sort by price, and see live availability and prices in SAR.',
      ar: 'تسوق من زول الثياب والعبايات والقهوة المختصة والمخبوزات ومنتجات السوق السوداني. تابع الفئات والأسعار والتوفر مباشرة بالريال السعودي.'
    },
    label: { en: 'Store', ar: 'المتجر' },
    indexable: true
  },
  portfolio: {
    path: '/portfolio',
    title: { en: 'Lookbook & Collections | ZOAL', ar: 'المعرض والمجموعات | زول' },
    description: {
      en: 'See the ZOAL lookbook: gold-thread tailoring, Sudanese thobes, silk abayas and the collections photographed at our Al Hofuf flagship lounge.',
      ar: 'شاهد معرض زول: تطريز بخيوط الذهب، الثياب السودانية، العبايات الحريرية، ومجموعات مصوّرة في صالتنا الرئيسية بالهفوف.'
    },
    label: { en: 'Portfolio', ar: 'المعرض' },
    indexable: true
  },
  about: {
    path: '/about',
    title: { en: 'Our Story & Heritage | ZOAL', ar: 'قصتنا وإرثنا | زول' },
    description: {
      en: 'Learn how ZOAL brings Sudanese tailoring together with specialty coffee, bakery and market essentials under one Saudi house in Al Hofuf.',
      ar: 'تعرّف على كيف يجمع زول الخياطة السودانية مع القهوة المختصة والمخبوزات ومنتجات السوق تحت بيت سعودي واحد في الهفوف.'
    },
    label: { en: 'About Us', ar: 'عن زول' },
    indexable: true
  },
  branches: {
    path: '/branches',
    title: { en: 'Store Locations & Branches | ZOAL', ar: 'فروعنا ومواقع المتاجر | زول' },
    description: {
      en: 'Find ZOAL branches, opening hours, phone numbers and directions. Visit us in Al Hofuf for fittings, coffee tastings and new launches.',
      ar: 'اعرف فروع زول وأوقات العمل وأرقام الهاتف والاتجاهات. زرنا في الهفوف للقياسات وتذوّق القهوة وأحدث الإصدارات.'
    },
    label: { en: 'Branches', ar: 'الفروع' },
    indexable: true
  },
  blog: {
    path: '/blog',
    title: { en: 'Journal: Coffee, Craft & Heritage | ZOAL', ar: 'المدونة: القهوة والحرفة والإرث | زول' },
    description: {
      en: 'Read ZOAL stories on saffron coffee rituals, wood-fired Hoboz bread and the craft of the Sudanese Toob.',
      ar: 'اقرأ قصص زول عن تقاليد القهوة بالزعفران، وخبز الهبوز، وحرفة الثوب السوداني.'
    },
    label: { en: 'Blog', ar: 'المدونة' },
    indexable: true
  },
  contact: {
    path: '/contact',
    title: { en: 'Contact ZOAL Al Hofuf | Private Inquiries & Support', ar: 'تواصل مع زول بالهفوف | الاستفسارات والدعم' },
    description: {
      en: 'Contact ZOAL for custom fittings, event bookings, bulk coffee orders or support. Reach our team by phone, email or WhatsApp.',
      ar: 'تواصل مع زول لطلب قياس خاص، حجز مناسبة، طلب قهوة بالجملة أو الدعم. اتصل بفريقنا أو راسلنا بالبريد أو واتساب.'
    },
    label: { en: 'Contact', ar: 'تواصل معنا' },
    indexable: true
  },
  faq: {
    path: '/faq',
    title: { en: 'Frequently Asked Questions | ZOAL', ar: 'الأسئلة الشائعة | زول' },
    description: {
      en: 'Answers on ZOAL orders, payment, delivery times, returns and custom tailoring requests, in Arabic and English.',
      ar: 'إجابات عن طلبات زول والدفع ومواعيد التوصيل والاسترجاع وطلبات الخياطة الخاصة، بالعربية والإنجليزية.'
    },
    label: { en: 'FAQ', ar: 'الأسئلة الشائعة' },
    indexable: true
  },
  privacy: {
    path: '/privacy-policy',
    title: { en: 'Privacy Policy | ZOAL', ar: 'سياسة الخصوصية | زول' },
    description: {
      en: 'How ZOAL collects, uses and protects your personal data, and how to exercise your privacy rights in Saudi Arabia.',
      ar: 'كيف يجمع زول بياناتك الشخصية ويستخدمها ويحميها، وكيف تمارس حقوقك في الخصوصية داخل السعودية.'
    },
    label: { en: 'Privacy Policy', ar: 'سياسة الخصوصية' },
    indexable: true
  },
  terms: {
    path: '/terms-and-conditions',
    title: { en: 'Terms and Conditions | ZOAL', ar: 'الشروط والأحكام | زول' },
    description: {
      en: 'The terms that govern ZOAL purchases, accounts, delivery and returns, written for customers in Saudi Arabia.',
      ar: 'الشروط التي تنظّم الشراء من زول والحسابات والتوصيل والاسترجاع، مكتوبة لعملائنا في السعودية.'
    },
    label: { en: 'Terms & Conditions', ar: 'الشروط والأحكام' },
    indexable: true
  },
  shipping: {
    path: '/shipping-policy',
    title: { en: 'Shipping and Delivery Policy | ZOAL', ar: 'سياسة الشحن والتوصيل | زول' },
    description: {
      en: 'ZOAL delivery windows, shipping fees by region, order tracking and pickup options for Al Hofuf and the rest of Saudi Arabia.',
      ar: 'مواعيد التوصيل من زول ورسوم الشحن حسب المنطقة وتتبع الطلبات وخيارات الاستلام في الهفوف وبقية مناطق السعودية.'
    },
    label: { en: 'Shipping Policy', ar: 'سياسة الشحن' },
    indexable: true
  },
  returns: {
    path: '/return-refund-policy',
    title: { en: 'Return and Refund Policy | ZOAL', ar: 'سياسة الاسترجاع والاستبدال | زول' },
    description: {
      en: 'When and how to return a ZOAL order, what can be exchanged, and how refunds are processed after we receive your item.',
      ar: 'متى وكيف تعيد طلب زول، وما الذي يمكن استبداله، وكيف تُعالج المبالغ المستردة بعد وصول المنتج إلينا.'
    },
    label: { en: 'Return Policy', ar: 'سياسة الاسترجاع' },
    indexable: true
  },
  cookies: {
    path: '/cookie-policy',
    title: { en: 'Cookie Policy | ZOAL', ar: 'سياسة ملفات تعريف الارتباط | زول' },
    description: {
      en: 'The cookies ZOAL uses, what each one does, and how to change your cookie choices at any time.',
      ar: 'ملفات تعريف الارتباط التي يستخدمها زول، ووظيفة كل ملف، وكيف تغيّر اختياراتك في أي وقت.'
    },
    label: { en: 'Cookie Policy', ar: 'سياسة الكوكيز' },
    indexable: true
  },
  deletion: {
    path: '/data-deletion',
    title: { en: 'Request Account Data Deletion | ZOAL', ar: 'طلب حذف بيانات الحساب | زول' },
    description: {
      en: 'Request deletion of your ZOAL account and personal data. See what is removed, what we must retain, and how long it takes.',
      ar: 'اطلب حذف حسابك في زول وبياناتك الشخصية. اعرف ما يُحذف وما يجب الاحتفاظ به والمدة المتوقعة.'
    },
    label: { en: 'Data Deletion', ar: 'حذف البيانات' },
    indexable: true
  },
  cart: {
    path: '/cart',
    title: { en: 'Shopping Cart | ZOAL', ar: 'سلة التسوق | زول' },
    description: {
      en: 'Review the items in your ZOAL cart before checkout.',
      ar: 'راجع المنتجات في سلة تسوقك قبل إتمام الطلب.'
    },
    label: { en: 'Cart', ar: 'سلة التسوق' },
    indexable: false
  },
  checkout: {
    path: '/checkout',
    title: { en: 'Secure Checkout | ZOAL', ar: 'إتمام الطلب بأمان | زول' },
    description: {
      en: 'Complete your ZOAL order with secure payment and delivery details.',
      ar: 'أكمل طلبك من زول مع بيانات الدفع والتوصيل الآمنة.'
    },
    label: { en: 'Checkout', ar: 'إتمام الطلب' },
    indexable: false
  },
  track: {
    path: '/track-order',
    title: { en: 'Track Your Order | ZOAL', ar: 'تتبع طلبك | زول' },
    description: {
      en: 'Track a ZOAL order with your order ID and see the latest recorded delivery status.',
      ar: 'تتبع طلبك من زول برقم الطلب واعرف آخر حالة توصيل مسجلة.'
    },
    label: { en: 'Track Order', ar: 'تتبع الطلب' },
    indexable: false
  },
  wishlist: {
    path: '/wishlist',
    title: { en: 'Wishlist | ZOAL', ar: 'المفضلة | زول' },
    description: {
      en: 'Your saved ZOAL products, kept for later.',
      ar: 'منتجاتك المحفوظة من زول لمتابعتها لاحقاً.'
    },
    label: { en: 'Wishlist', ar: 'المفضلة' },
    indexable: false
  },
  dashboard: {
    path: '/dashboard',
    title: { en: 'Account Dashboard | ZOAL', ar: 'لوحة الحساب | زول' },
    description: { en: 'Your ZOAL account, orders and invoices.', ar: 'حسابك في زول وطلباتك وفواتيرك.' },
    label: { en: 'Account', ar: 'الحساب' },
    indexable: false
  },
  admin: {
    path: '/admin',
    title: { en: 'Admin Portal | ZOAL', ar: 'بوابة الإدارة | زول' },
    description: { en: 'Private ZOAL operations portal.', ar: 'بوابة عمليات زول الخاصة.' },
    label: { en: 'Admin', ar: 'الإدارة' },
    indexable: false
  },
  login: {
    path: '/login',
    title: { en: 'Sign In | ZOAL', ar: 'تسجيل الدخول | زول' },
    description: { en: 'Sign in to your ZOAL account.', ar: 'سجّل الدخول إلى حسابك في زول.' },
    label: { en: 'Sign In', ar: 'تسجيل الدخول' },
    indexable: false
  },
  register: {
    path: '/register',
    title: { en: 'Create an Account | ZOAL', ar: 'إنشاء حساب | زول' },
    description: { en: 'Create a ZOAL account to track orders and save favourites.', ar: 'أنشئ حساباً في زول لتتبع الطلبات وحفظ المفضلة.' },
    label: { en: 'Create Account', ar: 'إنشاء حساب' },
    indexable: false
  },
  '404': {
    path: '/404',
    title: { en: 'Page Not Found | ZOAL', ar: 'الصفحة غير موجودة | زول' },
    description: {
      en: 'The page you requested is not available. Return to the ZOAL home page or browse the store.',
      ar: 'الصفحة المطلوبة غير متاحة. عُد إلى الصفحة الرئيسية لزول أو تصفّح المتجر.'
    },
    label: { en: 'Page Not Found', ar: 'صفحة غير موجودة' },
    indexable: false
  },
  'payment-simulate': {
    path: '/payment-simulate',
    title: { en: 'Payment | ZOAL', ar: 'الدفع | زول' },
    description: { en: 'Secure ZOAL payment step.', ar: 'خطوة الدفع الآمنة في زول.' },
    label: { en: 'Payment', ar: 'الدفع' },
    indexable: false
  }
};

// Category landing pages use the product-category query on the store URL.
const CATEGORY_SEO: Record<string, {
  title: Copy;
  description: Copy;
  label: Copy;
}> = {
  coffee: {
    title: { en: 'Specialty Coffee in Al Hofuf | ZOAL Coffee House', ar: 'قهوة مختصة في الهفوف | بيت القهوة زول' },
    description: {
      en: 'Enjoy specialty Arabica coffee in Al Hofuf: Royal Saffron Gold Latte, cold brew, Taif rose saffron tea and fresh café drinks at the ZOAL flagship lounge.',
      ar: 'استمتع بقهوة أرابيكا مختارة بعناية، ولاتيه الزعفران، والقهوة الباردة، ومشروبات الشاي المحضّرة في فرع زول بالهفوف.'
    },
    label: { en: 'Coffee House', ar: 'بيت القهوة' }
  },
  bakery: {
    title: { en: 'Sudanese Bakery & Snacks in Al Hofuf | ZOAL', ar: 'مخبوزات ووجبات خفيفة سودانية في الهفوف | زول' },
    description: {
      en: 'Fresh Sudanese bakery in Al Hofuf: traditional Hoboz bread, saffron Ghoriba biscuits and spiced Sambuxas baked daily at the ZOAL flagship lounge.',
      ar: 'تعرّف على مخبوزات زول الطازجة: خبز الهبوز السوداني التقليدي، والغريبة بالزعفران، والسمبوكس المحمّص، المخبوزة يومياً في الهفوف.'
    },
    label: { en: 'Bakery & Snacks', ar: 'المخبوزات والوجبات الخفيفة' }
  },
  market: {
    title: { en: 'Grocery & Sudanese Market in Al Hofuf | ZOAL', ar: 'بقالة وسوق سوداني في الهفوف | زول' },
    description: {
      en: 'Shop Sudanese grocery essentials in Al Hofuf: Kordofan hibiscus (Karkadeh), raw Hashab gum Arabic and traditional pantry products at ZOAL.',
      ar: 'تسوق من زول الكركديه العضوي، والصمغ العربي الخام، ومنتجات السودان التراثية المختارة بعناية من فرعنا في الهفوف.'
    },
    label: { en: 'Grocery & Market', ar: 'البقالة والسوق' }
  },
  fashion: {
    title: { en: 'Abayas & Sudanese Fashion in Al Hofuf | ZOAL', ar: 'عبايات وأزياء سودانية في الهفوف | زول' },
    description: {
      en: 'Discover women’s fashion in Al Hofuf: imported Sudanese Toob dresses, embroidered silk abayas and accessories selected at the ZOAL flagship lounge.',
      ar: 'اكتشف أزياء زول النسائية: الثوب السوداني المستورد والعبايات المطرزة بخيوط الذهب، مع اختيارات للمناسبات والاستخدام اليومي.'
    },
    label: { en: 'Abayas & Fashion', ar: 'العبايات والأزياء' }
  },
  thobes: {
    title: { en: 'Sudanese Thobes & Men\'s Wear in Al Hofuf | ZOAL', ar: 'ثياب سودانية وملابس رجالية في الهفوف | زول' },
    description: {
      en: 'Shop Sudanese thobes in Al Hofuf: the Luxury Sudanese White Thobe and the Modern Heritage Men’s Thobe at the ZOAL flagship lounge.',
      ar: 'تسوق الثياب السودانية في الهفوف: الثوب السوداني الأبيض الفاخر وثوب التراث العصري للرجال من متجر زول في الهفوف.'
    },
    label: { en: 'Thobes & Men\'s Wear', ar: 'الثياب والملابس الرجالية' }
  }
};

const FALLBACK_PAGE: PageSeo = {
  path: '/',
  title: { en: 'ZOAL', ar: 'زول' },
  description: { en: 'ZOAL, Al Hofuf, Saudi Arabia.', ar: 'زول، الهفوف، المملكة العربية السعودية.' },
  label: { en: 'Home', ar: 'الرئيسية' },
  indexable: false
};

function trimDescription(value: string, max = 165): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

function absoluteUrl(value?: string | null): string {
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith('data:')) return value;
  return `${window.location.origin}${value.startsWith('/') ? '' : '/'}${value}`;
}

export default function SEO({ currentPage, selectedProduct, selectedPost, authModalOpen, authModalView, products = [], contentIssue = null, forceNoindex = false, categoryFilter = 'all' }: SEOProps) {
  const { settings } = useBranding();
  const { i18n } = useTranslation();
  const lang: Lang = i18n.language === 'ar' ? 'ar' : 'en';
  const isAr = lang === 'ar';
  const origin = window.location.origin;

  useEffect(() => {
    const regionPage = getRegionPage(currentPage);
    const page: PageSeo = regionPage
      ? {
          path: regionPage.path,
          title: regionPage.title,
          description: regionPage.description,
          label: regionPage.label,
          indexable: true
        }
      : (PAGE_SEO[currentPage] || FALLBACK_PAGE);
    document.documentElement.lang = lang;
    document.documentElement.dir = isAr ? 'rtl' : 'ltr';

    // One place decides the metadata. Product and article views override the page copy.
    let title = page.title[lang];
    let description = trimDescription(page.description[lang]);
    let path = page.path;
    let label = page.label[lang];
    let indexable = page.indexable;
    let ogType: string = page.ogType || 'website';
    // A category filter on the store URL is a real landing page with its own metadata.
    const queryCategory = (new URLSearchParams(window.location.search).get('category') || '').trim().toLowerCase();
    const activeCategory = queryCategory || (categoryFilter && categoryFilter !== 'all' ? categoryFilter.trim().toLowerCase() : '');
    const categoryParam = currentPage === 'store' && !selectedProduct ? activeCategory : '';
    const categoryContent = categoryParam && categoryParam in CATEGORY_CONTENT
      ? CATEGORY_CONTENT[categoryParam as keyof typeof CATEGORY_CONTENT]
      : null;
    const categorySeo = categoryContent
      ? { title: categoryContent.title, description: categoryContent.description, label: categoryContent.label }
      : null;
    if (categorySeo) {
      title = categorySeo.title[lang];
      description = trimDescription(categorySeo.description[lang]);
      path = `/store?category=${encodeURIComponent(categoryParam)}`;
      label = categorySeo.label[lang];
    }
    const defaultSocialImage = `${origin}${BRANDING.SOCIAL_IMAGE}`;
    const isDefaultBrandLogo = !!settings.businessLogo && (settings.businessLogo === BRANDING.LOGO || settings.businessLogo.endsWith(BRANDING.LOGO));
    let image = (settings.businessLogo && !isDefaultBrandLogo ? absoluteUrl(settings.businessLogo) : '') || defaultSocialImage;
    let imageAlt = isAr ? `شعار ${settings.businessName}` : `${settings.businessName} logo`;
    let productName = '';
    let productBrand = '';
    let productSeo: Record<string, any> | null = null;
    let keywords = '';
    let canonicalOverride = '';

    if (contentIssue) {
      const unavailable = contentIssue.kind === 'unavailable';
      indexable = false;
      ogType = 'website';
      if (contentIssue.reason === 'product') {
        title = unavailable
          ? (isAr ? 'المنتج غير متاح مؤقتاً | زول' : 'Product Temporarily Unavailable | ZOAL')
          : (isAr ? 'المنتج غير موجود | زول' : 'Product Not Found | ZOAL');
        description = unavailable
          ? (isAr ? 'تعذّر تحميل هذا المنتج الآن. يرجى المحاولة مرة أخرى بعد قليل.' : 'We could not load this product right now. Please try again shortly.')
          : (isAr ? 'المنتج الذي طلبته غير متاح. تصفّح متجر زول لمنتجات أخرى.' : 'The product you requested is not available. Browse the ZOAL store for other products.');
        label = isAr ? (unavailable ? 'المنتج غير متاح مؤقتاً' : 'المنتج غير موجود') : (unavailable ? 'Product Temporarily Unavailable' : 'Product Not Found');
      } else if (contentIssue.reason === 'article') {
        title = unavailable
          ? (isAr ? 'المقال غير متاح مؤقتاً | مدونة زول' : 'Article Temporarily Unavailable | ZOAL Journal')
          : (isAr ? 'المقال غير موجود | مدونة زول' : 'Article Not Found | ZOAL Journal');
        description = unavailable
          ? (isAr ? 'تعذّر تحميل هذا المقال الآن. يرجى المحاولة مرة أخرى بعد قليل.' : 'We could not load this article right now. Please try again shortly.')
          : (isAr ? 'المقال الذي طلبته غير متاح. زر مدونة زول لقراءة قصص أخرى.' : 'The article you requested is not available. Visit the ZOAL Journal for other stories.');
        label = isAr ? (unavailable ? 'المقال غير متاح مؤقتاً' : 'المقال غير موجود') : (unavailable ? 'Article Temporarily Unavailable' : 'Article Not Found');
      } else {
        title = unavailable
          ? (isAr ? 'الموقع غير متاح مؤقتاً | زول' : 'Temporarily Unavailable | ZOAL')
          : (isAr ? 'الصفحة غير موجودة | زول' : 'Page Not Found | ZOAL');
        description = unavailable
          ? (isAr ? 'تعذّر تحميل هذه الصفحة الآن. يرجى المحاولة مرة أخرى بعد قليل.' : 'We could not load this page right now. Please try again shortly.')
          : (isAr ? 'الصفحة المطلوبة غير متاحة. عُد إلى الصفحة الرئيسية لزول أو تصفّح المتجر.' : 'The page you requested is not available. Return to the ZOAL home page or browse the store.');
        label = isAr ? (unavailable ? 'غير متاح مؤقتاً' : 'صفحة غير موجودة') : (unavailable ? 'Temporarily Unavailable' : 'Page Not Found');
      }
    }

    if (selectedPost) {
      const postTitle = isAr && selectedPost.title_ar ? selectedPost.title_ar : selectedPost.title;
      const postExcerpt = isAr
        ? (selectedPost.excerpt_ar || (selectedPost.content_ar || '').slice(0, 150))
        : (selectedPost.excerpt || '');
      title = `${postTitle} | ${isAr ? 'مدونة زول' : 'ZOAL Journal'}`;
      description = trimDescription(postExcerpt || (isAr ? 'مقال من مدونة زول بالهفوف.' : postTitle), 165);
      path = `/blog/${selectedPost.slug || selectedPost.id}`;
      if (selectedPost.canonical_url) canonicalOverride = selectedPost.canonical_url;
      label = postTitle;
      indexable = !selectedPost.status || selectedPost.status === 'published';
      ogType = 'article';
      if (selectedPost.featured_image) {
        image = absoluteUrl(selectedPost.featured_image);
        imageAlt = postTitle;
      }
    } else if (selectedProduct) {
      const productAny = selectedProduct as any;
      const arName = selectedProduct.nameAr || productAny.name_ar || '';
      productName = isAr && arName ? arName : selectedProduct.name;
      const builtSeo = buildCatalogSeo({
        groupId: productAny.group_id || productAny.product_group_id,
        category: selectedProduct.category,
        nameEn: productAny.nameEn || productAny.name_en || selectedProduct.name,
        nameAr: arName || productAny.name_ar || '',
        titleEn: productAny.title_en || productAny.titleEn || productAny.nameEn || selectedProduct.name,
        titleAr: productAny.title_ar || productAny.titleAr || arName || '',
        shortDescriptionEn: selectedProduct.subDescription || productAny.shortDescription || selectedProduct.description,
        shortDescriptionAr: productAny.short_description_ar || productAny.shortDescriptionAr,
        descriptionEn: selectedProduct.description,
        descriptionAr: productAny.description_ar || productAny.descriptionAr,
        images: selectedProduct.images || [],
        imageCount: selectedProduct.images?.length || 1
      });
      productSeo = {
        ...builtSeo,
        ...(productAny.seo_title_en ? { seo_title_en: productAny.seo_title_en } : {}),
        ...(productAny.seo_title_ar ? { seo_title_ar: productAny.seo_title_ar } : {}),
        ...(productAny.meta_description_en ? { meta_description_en: productAny.meta_description_en } : {}),
        ...(productAny.meta_description_ar ? { meta_description_ar: productAny.meta_description_ar } : {}),
        ...(productAny.seo_keywords_en ? { seo_keywords_en: productAny.seo_keywords_en } : {}),
        ...(productAny.seo_keywords_ar ? { seo_keywords_ar: productAny.seo_keywords_ar } : {}),
        ...(productAny.image_alt_en ? { image_alt_en: productAny.image_alt_en } : {}),
        ...(productAny.image_alt_ar ? { image_alt_ar: productAny.image_alt_ar } : {}),
        ...(Array.isArray(productAny.image_alts_en) && productAny.image_alts_en.length ? { image_alts_en: productAny.image_alts_en } : {}),
        ...(Array.isArray(productAny.image_alts_ar) && productAny.image_alts_ar.length ? { image_alts_ar: productAny.image_alts_ar } : {})
      };
      title = isAr ? productSeo.seo_title_ar : productSeo.seo_title_en;
      description = trimDescription(isAr ? productSeo.meta_description_ar : productSeo.meta_description_en, 160);
      keywords = isAr ? productSeo.seo_keywords_ar : productSeo.seo_keywords_en;
      path = `/store?product=${encodeURIComponent(selectedProduct.id)}`;
      label = productName;
      indexable = true;
      ogType = 'product';
      const productImage = selectedProduct.seoOpenGraphImage || resolveProductImage(selectedProduct);
      image = absoluteUrl(productImage) || image;
      imageAlt = isAr ? productSeo.image_alt_ar : productSeo.image_alt_en;
      if (selectedProduct.brand) productBrand = selectedProduct.brand;
    }

    if (authModalOpen) {
      // A login dialog is not a separate document; keep the underlying route metadata.
      indexable = false;
    }
    if (forceNoindex) indexable = false;

    // Every language has its own clean URL: /portfolio and /ar/portfolio.
    const toUrl = (targetPath: string, targetLang: Lang) => `${origin}${localizedPath(targetPath, targetLang)}`;
    const canonical = contentIssue ? '' : (canonicalOverride || toUrl(path, lang));
    const pageUrl = toUrl(path, lang);

    document.title = title;

    const setMeta = (attr: 'name' | 'property', key: string, content: string) => {
      if (!content) {
        document.querySelector(`meta[${attr}="${key}"]`)?.remove();
        return;
      }
      let element = document.querySelector(`meta[${attr}="${key}"]`);
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attr, key);
        document.head.appendChild(element);
      }
      element.setAttribute('content', content);
    };

    setMeta('name', 'description', description);
    setMeta('name', 'keywords', keywords);
    setMeta('name', 'robots', indexable
      ? 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
      : 'noindex, nofollow');
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:type', ogType);
    setMeta('property', 'og:url', canonical);
    setMeta('property', 'og:image', image);
    setMeta('property', 'og:image:alt', imageAlt);
    setMeta('property', 'og:site_name', ZOAL_BRAND.canonicalName);
    setMeta('property', 'og:locale', isAr ? 'ar_SA' : 'en_US');
    setMeta('property', 'og:locale:alternate', isAr ? 'en_US' : 'ar_SA');
    setMeta('name', 'twitter:card', 'summary_large_image');
    setMeta('name', 'twitter:title', title);
    setMeta('name', 'twitter:description', description);
    setMeta('name', 'twitter:image', image);
    setMeta('name', 'twitter:image:alt', imageAlt);

    if (contentIssue) {
      document.querySelector('link[rel="canonical"]')?.remove();
      document.querySelectorAll('link[rel="alternate"][hreflang]').forEach((link) => link.remove());
    } else {
      let canonicalLink = document.querySelector('link[rel="canonical"]');
      if (!canonicalLink) {
        canonicalLink = document.createElement('link');
        canonicalLink.setAttribute('rel', 'canonical');
        document.head.appendChild(canonicalLink);
      }
      canonicalLink.setAttribute('href', canonical);

      // hreflang pairs point at the real language URLs: /ar/... and the clean English path.
      const altAr = toUrl(path, 'ar');
      const altEn = toUrl(path, 'en');
      const hreflangs: Array<[string, string]> = [
        ['ar', altAr],
        ['en', altEn],
        ['x-default', altEn]
      ];
      hreflangs.forEach(([code, href]) => {
        let link = document.querySelector(`link[rel="alternate"][hreflang="${code}"]`);
        if (!link) {
          link = document.createElement('link');
          link.setAttribute('rel', 'alternate');
          link.setAttribute('hreflang', code);
          document.head.appendChild(link);
        }
        link.setAttribute('href', href);
      });
    }

    const injectJsonLd = (id: string, data: unknown) => {
      document.getElementById(id)?.remove();
      const script = document.createElement('script');
      script.id = id;
      script.type = 'application/ld+json';
      script.textContent = JSON.stringify(data);
      document.head.appendChild(script);
    };

    const businessLogoUrl = absoluteUrl(settings.businessLogo || settings.favicon) || defaultSocialImage;
    const postalAddress = {
      '@type': 'PostalAddress',
      streetAddress: ZOAL_BRANCH.streetAddress,
      addressLocality: ZOAL_BRANCH.addressLocality,
      addressRegion: ZOAL_BRANCH.addressRegion,
      postalCode: ZOAL_BRANCH.postalCode,
      addressCountry: ZOAL_BRANCH.addressCountry
    };
    const branchLocations = ZOAL_BRANCHES.map((branch) => ({
      '@type': 'Store',
      '@id': `${origin}/#location-${branch.id}`,
      name: branch.name,
      address: {
        '@type': 'PostalAddress',
        ...('streetAddress' in branch ? { streetAddress: branch.streetAddress } : {}),
        addressLocality: branch.addressLocality,
        addressRegion: branch.addressRegion,
        ...('postalCode' in branch ? { postalCode: branch.postalCode } : {}),
        addressCountry: branch.addressCountry
      },
      ...('lat' in branch ? { geo: { '@type': 'GeoCoordinates', latitude: branch.lat, longitude: branch.lng } } : {}),
      parentOrganization: { '@id': `${origin}/#organization` }
    }));
    const sameAs = [...new Set([...ZOAL_SOCIAL_PROFILES, settings.instagram, settings.twitter].filter(Boolean))];
    const orgSchema = {
      '@context': 'https://schema.org',
      '@type': ['Organization', 'Store'],
      '@id': `${origin}/#organization`,
      name: ZOAL_BRAND.canonicalName,
      alternateName: [...ZOAL_BRAND.alternateNames],
      url: origin,
      logo: { '@type': 'ImageObject', url: absoluteUrl(settings.favicon || settings.businessLogo) },
      email: settings.email || undefined,
      telephone: settings.phone || undefined,
      address: postalAddress,
      location: branchLocations,
      contactPoint: {
        '@type': 'ContactPoint',
        telephone: settings.phone || undefined,
        contactType: 'customer support',
        areaServed: 'SA',
        availableLanguage: ['Arabic', 'English']
      },
      sameAs
    };
    injectJsonLd('schema-organization', orgSchema);

    injectJsonLd('schema-website', {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': `${origin}/#website`,
      name: ZOAL_BRAND.canonicalName,
      alternateName: [...ZOAL_BRAND.alternateNames],
      url: origin,
      inLanguage: ['en', 'ar'],
      publisher: { '@id': `${origin}/#organization` }
    });

    const localBusinessSchema = {
      '@context': 'https://schema.org',
      '@type': ['LocalBusiness', 'CoffeeShop', 'Bakery', 'GroceryStore', 'ClothingStore'],
      '@id': `${origin}/#localbusiness`,
      name: ZOAL_BRAND.canonicalName,
      alternateName: [...ZOAL_BRAND.alternateNames],
      url: origin,
      image: businessLogoUrl,
      logo: { '@type': 'ImageObject', url: businessLogoUrl },
      telephone: settings.phone || undefined,
      email: settings.email || undefined,
      address: postalAddress,
      location: branchLocations,
      geo: {
        '@type': 'GeoCoordinates',
        latitude: ZOAL_BRANCH.lat,
        longitude: ZOAL_BRANCH.lng
      },
      openingHoursSpecification: [{
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
        opens: '08:00',
        closes: '00:00'
      }],
      priceRange: 'SAR',
      currenciesAccepted: 'SAR',
      areaServed: [
        { '@type': 'City', name: 'Al Hofuf' },
        { '@type': 'AdministrativeArea', name: 'Al Ahsa' },
        { '@type': 'City', name: 'Dammam' },
        { '@type': 'Country', name: 'Saudi Arabia' }
      ],
      hasMap: `https://www.google.com/maps/search/?api=1&query=${ZOAL_BRANCH.lat},${ZOAL_BRANCH.lng}`,
      sameAs,
      parentOrganization: { '@id': `${origin}/#organization` }
    };
    injectJsonLd('schema-localbusiness', localBusinessSchema);

    if (regionPage) {
      injectJsonLd('schema-webpage', {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name: title,
        description,
        inLanguage: isAr ? 'ar-SA' : 'en',
        isPartOf: { '@id': `${origin}/#website` },
        publisher: { '@id': `${origin}/#organization` },
        about: regionPage.hasPhysicalStore
          ? { '@type': 'Store', '@id': `${origin}/#localbusiness`, name: ZOAL_BRAND.canonicalName }
          : {
              '@type': 'City',
              name: regionPage.cityName[lang],
              containedInPlace: { '@type': 'Country', name: 'Saudi Arabia' }
            }
      });
    } else {
      document.getElementById('schema-webpage')?.remove();
    }

    const crumbs: any[] = [
      { '@type': 'ListItem', position: 1, name: isAr ? 'الرئيسية' : 'Home', item: toUrl('/', lang) }
    ];
    if (contentIssue) {
      document.getElementById('schema-breadcrumb')?.remove();
    } else if (selectedPost) {
      crumbs.push({
        '@type': 'ListItem',
        position: 2,
        name: isAr ? 'المدونة' : 'Blog',
        item: toUrl('/blog', lang)
      });
      crumbs.push({ '@type': 'ListItem', position: 3, name: label, item: pageUrl });
    } else if (selectedProduct) {
      crumbs.push({
        '@type': 'ListItem',
        position: 2,
        name: isAr ? 'المتجر' : 'Store',
        item: toUrl('/store', lang)
      });
      crumbs.push({ '@type': 'ListItem', position: 3, name: label, item: pageUrl });
    } else if (categorySeo) {
      crumbs.push({ '@type': 'ListItem', position: 2, name: isAr ? 'المتجر' : 'Store', item: toUrl('/store', lang) });
      crumbs.push({ '@type': 'ListItem', position: 3, name: label, item: pageUrl });
    } else if (page.path !== '/') {
      crumbs.push({ '@type': 'ListItem', position: 2, name: label, item: pageUrl });
    }
    if (!contentIssue) {
      injectJsonLd('schema-breadcrumb', {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        name: ZOAL_BRAND.canonicalName,
        itemListElement: crumbs
      });
    }

    // Store collection page: list only the products that are visible in the catalog.
    const collectionProducts = categoryParam
      ? products.filter((item) => String(item.category || '').toLowerCase() === categoryParam)
      : products;
    if (currentPage === 'store' && !selectedProduct && collectionProducts.length > 0) {
      injectJsonLd('schema-collection', {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: title,
        description,
        url: canonical,
        isPartOf: { '@id': `${origin}/#website` },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: Math.min(collectionProducts.length, 24),
          itemListElement: collectionProducts.slice(0, 24).map((item, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            url: toUrl(`/store?product=${encodeURIComponent(item.id)}`, lang),
            name: isAr ? item.nameAr || item.name : item.name
          }))
        }
      });
    } else {
      document.getElementById('schema-collection')?.remove();
    }

    if (selectedProduct) {
      const price = Number(selectedProduct.salePrice || selectedProduct.price || 0);
      const hasRealPrice = price > 0 && (selectedProduct as any).price_needs_review !== true;
      const hasStockState = typeof selectedProduct.inventory === 'number' && Number.isFinite(selectedProduct.inventory);
      // Price and stock are published only when they are real values. Ratings from
      // seeded demo reviews are not published as structured data.
      const offers: Record<string, any> | undefined = hasRealPrice || hasStockState ? {
        '@type': 'Offer',
        url: pageUrl,
        priceCurrency: selectedProduct.currency || 'SAR',
        ...(hasRealPrice ? { price: price.toFixed(2) } : {}),
        ...(hasStockState ? { availability: selectedProduct.inventory > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' } : {}),
        itemCondition: 'https://schema.org/NewCondition',
        seller: { '@id': `${origin}/#localbusiness`, name: ZOAL_BRAND.canonicalName }
      } : undefined;
      const productAltList = productSeo
        ? (isAr ? productSeo.image_alts_ar : productSeo.image_alts_en) || []
        : [];
      const altProductName = isAr
        ? ((selectedProduct as any).name || (selectedProduct as any).name_en || (selectedProduct as any).nameEn || '')
        : (selectedProduct.nameAr || (selectedProduct as any).name_ar || '');
      const productSchema: Record<string, any> = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        '@id': `${pageUrl}#product`,
        url: pageUrl,
        name: productName,
        ...(altProductName && altProductName !== productName ? { alternateName: altProductName } : {}),
        image: (selectedProduct.images?.length ? selectedProduct.images : [image])
          .map(absoluteUrl)
          .filter(Boolean)
          .map((url: string, index: number) => ({
            '@type': 'ImageObject',
            url,
            name: productAltList[index] || imageAlt,
            caption: productAltList[index] || imageAlt
          })),
        description: trimDescription(
          (isAr && ((selectedProduct as any).description_ar || (selectedProduct as any).descriptionAr)) ||
            selectedProduct.description ||
            selectedProduct.subDescription ||
            productName,
          500
        ),
        sku: selectedProduct.sku || `ZOAL-${selectedProduct.id.slice(0, 8).toUpperCase()}`,
        ...(productBrand ? { brand: { '@type': 'Brand', name: productBrand } } : {}),
        ...(productSeo ? {
          category: isAr ? productSeo.category_label_ar : productSeo.category_label_en,
          keywords: isAr ? productSeo.seo_keywords_ar : productSeo.seo_keywords_en,
          inLanguage: isAr ? 'ar-SA' : 'en'
        } : {}),
        offers
      };
      injectJsonLd('schema-product', productSchema);
    } else {
      document.getElementById('schema-product')?.remove();
    }

    if (selectedPost) {
      const postTitle = isAr && selectedPost.title_ar ? selectedPost.title_ar : selectedPost.title;
      const postExcerpt = isAr
        ? (selectedPost.excerpt_ar || (selectedPost.content_ar || '').slice(0, 150) || selectedPost.excerpt || '')
        : (selectedPost.excerpt || '');
      const authorName = selectedPost.zoal_blog_authors
        ? (isAr && selectedPost.zoal_blog_authors.name_ar ? selectedPost.zoal_blog_authors.name_ar : selectedPost.zoal_blog_authors.name)
        : settings.businessName;
      injectJsonLd('schema-article', {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        '@id': `${pageUrl}#article`,
        url: pageUrl,
        headline: postTitle,
        description: trimDescription(postExcerpt || postTitle, 300),
        image: [absoluteUrl(selectedPost.featured_image) || image],
        datePublished: selectedPost.published_at || selectedPost.created_at || undefined,
        dateModified: selectedPost.updated_at || selectedPost.published_at || selectedPost.created_at || undefined,
        inLanguage: isAr ? 'ar-SA' : 'en',
        articleSection: isAr && selectedPost.zoal_blog_categories?.name_ar
          ? selectedPost.zoal_blog_categories.name_ar
          : selectedPost.zoal_blog_categories?.name || undefined,
        author: { '@type': 'Person', name: authorName },
        publisher: { '@id': `${origin}/#organization` },
        mainEntityOfPage: { '@type': 'WebPage', '@id': pageUrl }
      });
    } else {
      document.getElementById('schema-article')?.remove();
    }

    // FAQPage schema is owned by the FAQ view so its questions match the visible accordion.
  }, [currentPage, selectedProduct, selectedPost, lang, isAr, settings, products, authModalOpen, authModalView, contentIssue, forceNoindex, categoryFilter]);

  return null;
}
