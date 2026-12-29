import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Search, SlidersHorizontal, Heart, ShoppingBag, Eye, X, SearchX 
} from 'lucide-react';
import { Product, BusinessCategory } from '../types';
import ScrollZoomImage from './ScrollZoomImage';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { SafeImage, useGlobalProductsWithStatus, useGlobalImages, resolveProductImage, normalizeCategory, getLocalizedProductName } from '../imageRegistry';
import { formatCurrency, arabicProductDescription } from '../utils';
import { categoryApi } from '../lib/categoryApi';
import { CATEGORY_CONTENT } from '../lib/categoryContent';
import { localizedPath } from '../lib/languageUrls';

interface StoreProps {
  onProductSelect: (product: Product) => void;
  onAddToCart: (product: Product, quantity: number, option?: string) => void;
  onToggleWishlist: (productId: string) => void;
  wishlist: string[];
  initialCategoryFilter?: string;
}

const isImgValid = (val: any): boolean => {
  if (!val || typeof val !== 'string') return false;
  const t = val.trim();
  if (!t || t === 'null' || t === 'undefined' || t === 'none' || t === '[object Object]') return false;
  if (t.startsWith('/images/collections/') || t.startsWith('/images/about/')) return false;
  return true;
};

export default React.memo(function Store({
  onProductSelect,
  onAddToCart,
  onToggleWishlist,
  wishlist,
  initialCategoryFilter = 'all'
}: StoreProps) {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language === 'ar';
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>(initialCategoryFilter);
  const [activeBrand, setActiveBrand] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'featured' | 'newest' | 'best_sellers' | 'rating' | 'price-low' | 'price-high'>('featured');
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [selectedOption, setSelectedOption] = useState<string>('');

  // Premium button state locks & visual indicators in Store
  const [addingId, setAddingId] = useState<string | null>(null);
  const [successId, setSuccessId] = useState<string | null>(null);

  // Hook subscriptions
  const { products: allProducts, isLoading: productsLoading } = useGlobalProductsWithStatus();
  const globalImages = useGlobalImages();

  // Authoritative CMS lists. null means the request has not completed or failed; an empty array is valid server state.
  const [serverCategories, setServerCategories] = useState<any[] | null>(null);
  const [serverBrands, setServerBrands] = useState<any[] | null>(null);

  useEffect(() => {
    let active = true;

    categoryApi.list()
      .then((rows) => {
        if (active) setServerCategories(Array.isArray(rows) ? rows : []);
      })
      .catch((error) => {
        console.warn('[Audit] Store category API unavailable; using compatibility fallback.', error);
        if (active) setServerCategories(null);
      });

    (async () => {
      try {
        const { data: { session } } = await (await import('../lib/supabaseClient')).supabaseClient.auth.getSession();
        const headers: HeadersInit = { Accept: 'application/json' };
        if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
        const response = await fetch('/api/brands', { headers, cache: 'no-store' });
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(payload?.error || payload?.message || `Brand request failed (${response.status})`);
        const rows = Array.isArray(payload) ? payload : payload?.data || payload?.brands || [];
        if (active) setServerBrands(Array.isArray(rows) ? rows : []);
      } catch (error) {
        console.warn('[Audit] Store brand API unavailable; using compatibility fallback.', error);
        if (active) setServerBrands(null);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const [activeFilter, setActiveFilter] = useState<string>('all');
  const categories = useMemo(() => {
    if (serverCategories !== null) {
      const published = serverCategories.filter((c: any) => c.status === 'Published' || c.status === undefined);
      const list = [
        { id: 'all', name: t('store.category.all'), featuredImage: '' },
        ...published.map((c: any) => {
          const catId = c.slug || c.id;
          const key = `store.category.${catId}`;
          const hasKey = i18n.exists(key);
          let localizedName = hasKey ? t(key) : '';
          if (!localizedName) {
            localizedName = isAr ? (c.nameAr || c.name_ar || c.name) : (c.nameEn || c.name);
          }
          const featuredImg = (c.featuredImage && isImgValid(c.featuredImage)) ? c.featuredImage :
                              (c.image && isImgValid(c.image)) ? c.image :
                              (c.imageUrl && isImgValid(c.imageUrl)) ? c.imageUrl : '';
          return {
            id: catId,
            slug: c.slug,
            name: localizedName,
            featuredImage: featuredImg,
            bannerImage: c.bannerImage || '',
            image: c.image || '',
            imageUrl: c.imageUrl || ''
          };
        })
      ];
      const seen = new Set();
      return list.filter((item: any) => {
        if (!item.id || seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
    }

    return [
      { id: 'all', name: t('store.category.all'), featuredImage: '' }
    ];
  }, [serverCategories, t, isAr, i18n]);

  const brandsList = useMemo(() => {
    if (serverBrands !== null) {
      const published = serverBrands.filter((b: any) => b.status === 'Published' || b.status === undefined || b.featuredToggle);
      const list = [
        { id: 'all', name: t('store.all_brands', { defaultValue: 'All Brands' }) },
        ...published.map((b: any) => ({ id: b.name || b.id, name: b.name || b.nameEn || b.nameAr || String(b.id) }))
      ];
      const seen = new Set();
      return list.filter((item: any) => {
        if (!item.id || seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
    }

    return [
      { id: 'all', name: t('store.all_brands', { defaultValue: 'All Brands' }) }
    ];
  }, [serverBrands, t]);

  // Sync category filter if received as a prop
  React.useEffect(() => {
    if (initialCategoryFilter) {
      setActiveCategory(initialCategoryFilter);
    }
  }, [initialCategoryFilter]);

  // Compute filtered & sorted product list with strict validation of elements
  const filteredProducts = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    const rawFiltered = allProducts.filter((product) => {
      const matchSearch =
        !term ||
        (product.name || '').toLowerCase().includes(term) ||
        (product.nameEn || '').toLowerCase().includes(term) ||
        (product.nameAr || '').toLowerCase().includes(term) ||
        (product.title_ar || '').toLowerCase().includes(term) ||
        (product.description || '').toLowerCase().includes(term) ||
        (product.description_ar || '').toLowerCase().includes(term) ||
        (product.shortDescription || '').toLowerCase().includes(term) ||
        (product.short_description_ar || '').toLowerCase().includes(term) ||
        (product.story || '').toLowerCase().includes(term);
      
      const matchCategory = activeCategory === 'all' || normalizeCategory(product.category) === normalizeCategory(activeCategory);
      const productBrandId = String(
        (product as any).brand_id ??
        (product as any).brandId ??
        ((product as any).brand && typeof (product as any).brand === 'object' ? ((product as any).brand.id ?? (product as any).brand.name) : (product as any).brand) ??
        ''
      );
      const matchBrand = activeBrand === 'all' || productBrandId === activeBrand;
      const isProductInStock = product.inventory === undefined || product.inventory > 0;
      const matchFilter = 
        activeFilter === 'all' ||
        (activeFilter === 'in_stock' && isProductInStock) ||
        (activeFilter === 'featured' && (product.isFeatured || product.is_featured || product.featured)) ||
        (activeFilter === 'popular' && (product.isPopular || product.is_popular || product.popular)) ||
        (activeFilter === 'new_arrivals' && (product.isNewArrival || product.is_new_arrival)) ||
        (activeFilter === 'latest' && (product.isNewArrival || product.is_new_arrival)) ||
        (activeFilter === 'best_sellers' && (product.isBestSeller || product.is_best_seller)) ||
        (activeFilter === 'recommended' && (product.isRecommended || product.is_recommended)) ||
        (activeFilter === 'limited_edition' && (product.isLimitedEdition || product.is_limited_edition)) ||
        (activeFilter === 'seasonal' && (product.isSeasonal || product.is_seasonal)) ||
        (activeFilter === 'staff_pick' && (product.isStaffPick || product.is_staff_pick)) ||
        (activeFilter === 'luxury_choice' && (product.isLuxuryChoice || product.is_luxury_choice));

      return matchSearch && matchCategory && matchBrand && matchFilter;
    });

    return rawFiltered.sort((a, b) => {
      if (sortBy === 'price-low') return a.price - b.price;
      if (sortBy === 'price-high') return b.price - a.price;
      if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0);
      if (sortBy === 'featured') return (Boolean((b as any).isFeatured ?? (b as any).is_featured ?? (b as any).featured) ? 1 : 0) - (Boolean((a as any).isFeatured ?? (a as any).is_featured ?? (a as any).featured) ? 1 : 0);
      if (sortBy === 'newest') return new Date(b.createdAt || '').getTime() - new Date(a.createdAt || '').getTime();
      if (sortBy === 'best_sellers') return (Boolean((b as any).isBestSeller ?? (b as any).is_best_seller) ? 1 : 0) - (Boolean((a as any).isBestSeller ?? (a as any).is_best_seller) ? 1 : 0);
      return 0; // Default sorting
    });
  }, [allProducts, searchTerm, activeCategory, activeBrand, activeFilter, sortBy]);

  // Keyboard Escape dismissal for quick view modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && quickViewProduct) {
        setQuickViewProduct(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [quickViewProduct]);
  const getProductOptions = (category: BusinessCategory) => {
    switch (category) {
      case 'coffee': return ['Whole Beans', 'Infused Ground', 'Fine Roasted Espresso'];
      case 'bakery': return ['Fresh Baked Daily Lot', 'Sealed Presentation Pack'];
      case 'market': return ['Standard Burlap Bag', 'Hermetically Sealed Tin (+0.00 SAR)'];
      case 'fashion': return ['Standard Fit drape (4.5m)', 'Premium Presentation Box (+0.00 SAR)'];
      case 'thobes': return ['Standard Fit', 'Tailored Fit (+0.00 SAR)'];
      default: return ['Standard Luxury Pack'];
    }
  };

  const getLocalizedOption = (opt: string) => {
    if (!isAr) return opt;
    const optionsMap: Record<string, string> = {
      'Whole Beans': 'حبوب كاملة',
      'Infused Ground': 'مطحونة ممزوجة',
      'Fine Roasted Espresso': 'إسبريسو محمص ناعم',
      'Fresh Baked Daily Lot': 'دفعة مخبوزة طازجة يومياً',
      'Sealed Presentation Pack': 'عبوة عرض مغلقة آمنة',
      'Standard Burlap Bag': 'كيس خيش قياسي',
      'Hermetically Sealed Tin (+0.00 SAR)': 'علبة معدنية محكمة (+0.00 ر.س)',
      'Standard Fit drape (4.5m)': 'ثوب جاهز (4.5 متر)',
      'Premium Presentation Box (+0.00 SAR)': 'صندوق هدايا فاخر (+0.00 ر.س)',
      'Standard Fit': 'مقاس قياسي',
      'Tailored Fit (+0.00 SAR)': 'خياطة حسب المقاس (+0.00 ر.س)',
      'Standard Luxury Pack': 'عبوة فاخرة'
    };
    return optionsMap[opt] || opt;
  };

  const handleQuickViewOpen = (product: Product, e: React.MouseEvent) => {
    e.stopPropagation();
    const opts = getProductOptions(product.category);
    setSelectedOption(opts[0]);
    setQuickViewProduct(product);
  };

  // Compute active category details and banner image dynamically
  const categoryHeaderDetails = useMemo(() => {
    if (activeCategory === 'all') return null;

    let imgUrl = '';

    // Prefer the same authoritative category record used by the filter cards.
    if (serverCategories !== null) {
      const matched = serverCategories.find((c: any) => (c.slug || c.id) === activeCategory);
      if (matched) {
        const candidates = [matched.bannerImage, matched.featuredImage, matched.image, matched.imageUrl];
        for (const val of candidates) {
          if (isImgValid(val)) {
            imgUrl = val.trim();
            break;
          }
        }
      }
    }

    const detailsMap: Record<string, { title: string; subtitle: string; desc: string }> = {
      coffee: {
        title: t('scroll.c_t', { defaultValue: 'Crafted for Every Moment' }),
        subtitle: isAr ? 'بيت القهوة - COFFEE HOUSE' : 'COFFEE HOUSE',
        desc: t('scroll.c_d', { defaultValue: 'Premium specialty coffee made from carefully selected beans, delivering rich flavor, refined quality, and the true spirit of Arabian hospitality in every cup.' })
      },
      bakery: {
        title: t('scroll.b_t', { defaultValue: 'Crafted with Heritage Baked to Perfection' }),
        subtitle: isAr ? 'المخبوزات والوجبات الخفيفة - BAKERY & SNACKS' : 'BAKERY & SNACKS',
        desc: t('scroll.b_d', { defaultValue: 'From authentic Hoboz bread to handcrafted pastries, premium biscuits, and traditional sweets—every creation reflects timeless recipes and exceptional quality.' })
      },
      market: {
        title: t('scroll.m_t', { defaultValue: 'Fresh Essentials Every Day' }),
        subtitle: isAr ? 'السوق والبقالة - MARKET & GROCERY' : 'MARKET & GROCERY',
        desc: t('scroll.m_d', { defaultValue: 'Discover premium groceries, fresh ingredients, daily essentials, beverages, snacks, and household products carefully selected for quality and convenience.' })
      },
      fashion: {
        title: t('scroll.f_t', { defaultValue: 'Fashion & Beauty' }),
        subtitle: isAr ? 'المجموعات الفاخرة - PREMIUM COLLECTIONS' : 'PREMIUM COLLECTIONS',
        desc: t('scroll.f_d', { defaultValue: "Discover Sudanese fashion, elegant women's wear, abayas, modest wear, traditional men's attire, cosmetics, perfumes, and carefully selected beauty essentials for every occasion." })
      },
      thobes: {
        title: t('scroll.t_t', { defaultValue: 'Timeless Sudanese Style' }),
        subtitle: isAr ? 'الثياب والملابس الرجالية' : "THOBES & MEN'S WEAR",
        desc: t('scroll.t_d', { defaultValue: "Discover authentic Sudanese thobes and traditional men's attire, carefully selected for comfort, quality, and timeless elegance." })
      }
    };

    const categoryContent = activeCategory in CATEGORY_CONTENT
      ? CATEGORY_CONTENT[activeCategory as keyof typeof CATEGORY_CONTENT]
      : null;
    const categoryLang = isAr ? 'ar' : 'en';
    const fallbackDetails = detailsMap[activeCategory] || { title: activeCategory.toUpperCase(), subtitle: activeCategory.toUpperCase(), desc: '' };

    return {
      ...fallbackDetails,
      desc: categoryContent ? categoryContent.description[categoryLang] : fallbackDetails.desc,
      intro: categoryContent ? categoryContent.intro[categoryLang] : '',
      deliveryNote: categoryContent ? categoryContent.deliveryNote[categoryLang] : '',
      categoryId: categoryContent ? activeCategory : null,
      img: imgUrl
    };
  }, [activeCategory, serverCategories, isAr, t]);

  return (
    <div className="bg-black text-white min-h-screen pt-[48px] sm:pt-[60px] md:pt-[80px] pb-10 md:pb-16">
      
      {/* Decorative Gold Header Aura */}
      <div className="absolute top-0 left-1/4 right-1/4 h-[200px] gold-glow-orb opacity-5 pointer-events-none" />
 
      <div className="max-w-7xl mx-auto px-1 sm:px-6 lg:px-8">
        
        {/* Compact Elegant Header */}
        <div className="text-left rtl:text-right mb-0.5 sm:mb-1 md:mb-2.5">
          <div className="inline-flex items-center gap-1 mb-0.5 md:mb-1 justify-start rtl:justify-end">
            <span className="w-1 h-1 rounded-full bg-gold-pure" />
            <span className="text-[8px] md:text-[10px] tracking-[0.2em] font-display text-gold-pure uppercase font-medium">
              {isAr ? 'المتجر' : 'STORE'}
            </span>
          </div>
          <h1 className="text-[15px] md:text-[22px] lg:text-[24px] font-medium tracking-[0.02em] leading-tight md:leading-[1.1] font-display text-white normal-case">
            {isAr ? 'اكتشف المنتجات' : 'Discover Products'}
          </h1>
        </div>

        {/* Filter bars / Search tools */}
        <div className="bg-[#030303] sm:bg-glass border border-white/5 rounded-sm px-1 pt-1 sm:pt-1.5 pb-0.5 md:p-3.5 mb-1 md:mb-3.5 space-y-0.5 md:space-y-2.5 relative z-30">
          
          {/* Combined Toolbar: Search Box + Filters on Desktop/Tablet */}
          <div className="flex w-full flex-col items-stretch gap-1.5 sm:flex-row sm:items-center md:gap-3">
            {/* Search Box */}
            <div className="relative w-full sm:w-[62%] md:w-auto md:flex-1">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-zinc-500">
                <Search className="w-3.5 h-3.5" />
              </span>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t('store.search')}
                aria-label={t('store.search_aria', { defaultValue: 'Search for products' })}
                className="w-full pl-9 pr-4 h-9 md:h-11 bg-black/60 border border-white/5 rounded-sm text-xs md:text-sm placeholder-zinc-500 focus:outline-none focus:border-gold-pure focus:ring-1 focus:ring-gold-pure/30 text-white transition-all duration-300 rtl:pr-9 rtl:pl-4 rtl:text-right"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-zinc-500 hover:text-white"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Filters & Sorting Controls */}
            <div className="flex w-full shrink-0 items-center justify-between space-x-1.5 sm:w-[38%] sm:justify-end md:w-auto md:space-x-3 rtl:space-x-reverse">
              {brandsList.length > 1 && (
                <select
                  value={activeBrand}
                  onChange={(e) => setActiveBrand(e.target.value)}
                  aria-label={t('store.brand_filter', { defaultValue: 'Filter by brand' })}
                  className="hidden md:block bg-black border border-white/5 rounded-sm text-[10px] md:text-[11px] text-zinc-400 py-2 px-2.5 focus:outline-none focus:border-gold-pure/40 md:min-w-[150px]"
                >
                  {brandsList.map((brand) => (
                    <option key={brand.id} value={brand.id}>{brand.name}</option>
                  ))}
                </select>
              )}
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                aria-label={t('store.sort.label', { defaultValue: 'Sort products' })}
                className="w-full min-w-0 max-w-none bg-black border border-white/5 rounded-sm text-[10px] md:text-[11px] text-zinc-400 py-1 md:py-2 px-1.5 md:px-2.5 focus:outline-none focus:border-gold-pure/40 rtl:text-right h-9 md:h-11 md:min-w-[180px]"
              >
                <option value="featured">{t('store.sort.featured')}</option>
                <option value="newest">{t('store.sort.newest')}</option>
                <option value="best_sellers">{t('store.sort.best_sellers')}</option>
                <option value="rating">{t('store.sort.rating')}</option>
                <option value="price-low">{t('store.sort.price_low')}</option>
                <option value="price-high">{t('store.sort.price_high')}</option>
              </select>
            </div>
          </div>

          {/* Results count & Browse Categories indicator */}
          <div className="flex justify-between items-center text-[8.5px] md:text-[10px] tracking-[0.15em] text-zinc-500 uppercase border-t border-white/5 pt-1.5 sm:pt-2 md:pt-3.5 mt-1 sm:mt-2 md:mt-3.5 mb-1.5 sm:mb-[4px] md:mb-0">
            <span className="font-semibold text-gold-pure/90">{isAr ? 'تصفح الفئات' : 'Browse Categories'}</span>
                                <span className="text-zinc-500 font-medium">
              {isAr ? `${filteredProducts.length} نتيجة` : `${filteredProducts.length} RESULTS FOUND`}
            </span>
          </div>

          {/* Category Cards */}
          <div className="flex flex-nowrap md:grid md:grid-cols-6 gap-1.5 md:gap-2.5 overflow-x-auto md:overflow-x-visible pb-2 md:pb-0 category-scroll-indicator snap-x snap-mandatory touch-pan-x pt-0 md:pt-1">
            {categories.map((cat) => {
              const candidates = [
                (cat as any).featuredImage,
                (cat as any).bannerImage,
                (cat as any).image,
                (cat as any).imageUrl
              ];
              let imgSrc = '';
              for (const val of candidates) {
                if (isImgValid(val)) {
                  imgSrc = val.trim();
                  break;
                }
              }
              const isActive = activeCategory === cat.id;

              return (
                <button
                  key={cat.id}
                  onClick={() => {
                    setActiveCategory(cat.id);
                    if (cat.id !== 'all') {
                      setSearchTerm('');
                    }
                  }}
                  aria-label={t('store.category.aria_label', { name: cat.name, defaultValue: `View ${cat.name} collection` })}
                  aria-pressed={isActive}
                  className={`group relative flex flex-col items-center justify-center h-[64px] sm:h-[88px] lg:h-[100px] w-[150px] md:w-full flex-none md:flex-initial shrink-0 snap-start gap-1.5 sm:gap-2.5 lg:gap-4 px-1.5 sm:px-3 rounded-sm border transition-all duration-500 overflow-hidden cursor-pointer ${
                    isActive
                      ? 'bg-[#111] border-gold-pure/40 shadow-[0_0_15px_rgba(212,175,55,0.15)]'
                      : 'bg-zinc-950/40 border-white/5 hover:border-gold-pure/20 hover:bg-[#0a0a0a]'
                  }`}
                >
                  {/* Background Image filling the card perfectly */}
                  <div className="absolute inset-0 z-0 overflow-hidden">
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={cat.name}
                        className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-105"
                        loading="eager"
                        decoding="sync"
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#1a1510] via-[#0d0b08] to-black" />
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-black/75 transition-opacity duration-300 group-hover:bg-black/65" />
                  </div>

                  <span
                    className={`text-[7px] sm:text-[9px] text-center leading-tight uppercase font-display tracking-[0.12em] relative z-10 transition-colors duration-300 px-1 ${
                      isActive ? 'text-gold-light font-bold' : 'text-zinc-300 group-hover:text-gold-light'
                    }`}
                  >
                    {cat.name}
                  </span>
                  
                  {isActive && (
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-gold-pure/10 to-transparent z-10" />
                  )}
                </button>
              );
            })}
          </div>

        </div>

        {/* Category Header Banner / Collection Hero Section */}
        {categoryHeaderDetails && (
          <div
            key={`banner-${activeCategory}`}
            className="mb-1 md:mb-10 relative rounded-sm overflow-hidden border border-white/5 bg-[#000] group h-[96px] md:h-[240px]"
          >
            {/* Background image matrix with custom opacity controls */}
            <SafeImage
              src={categoryHeaderDetails.img}
              alt={categoryHeaderDetails.title}
              containerClassName="absolute inset-0 z-0 overflow-hidden"
              className={`w-full h-full select-none pointer-events-none transition-all duration-700 ${
                activeCategory === 'market'
                  ? 'opacity-100 group-hover:brightness-105'
                  : 'opacity-40 group-hover:opacity-50 scale-100 group-hover:scale-[1.02] group-hover:brightness-105'
              }`}
              category={activeCategory as BusinessCategory}
              forceCover={true}
              priority={true}
              disableFallback={true}
            />

            {/* Cinematic top-and-bottom gradient plus a soft-light blend mask for rich presence */}
            <div className={`absolute inset-0 z-10 ${
              activeCategory === 'market'
                ? 'bg-gradient-to-t from-black/85 via-black/10 to-black/35'
                : 'bg-gradient-to-t from-black via-black/40 to-transparent'
            }`} />
            {activeCategory !== 'market' && <div className="absolute inset-0 bg-black/10 z-10" />}

            {/* Banner Text Contents */}
            <div className="absolute inset-0 z-20 flex flex-col justify-end p-3 sm:p-8 text-left max-w-2xl">
              <span className="text-[7.5px] sm:text-[10px] uppercase tracking-[0.4em] text-gold-pure font-bold font-display mb-0.5 sm:mb-2 ml-0.5">
                {categoryHeaderDetails.subtitle}
              </span>
              <h2 className="text-xs sm:text-2xl font-bold tracking-[0.1em] text-white uppercase font-display mb-0.5 sm:mb-2 ml-0.5 select-none">
                {categoryHeaderDetails.title}
              </h2>
              <p className="hidden sm:block text-zinc-400 text-[10px] sm:text-xs tracking-wide max-w-xl font-sans leading-relaxed select-none ml-0.5">
                {categoryHeaderDetails.desc}
              </p>
            </div>
          </div>
        )}

        {categoryHeaderDetails && (categoryHeaderDetails.intro || categoryHeaderDetails.deliveryNote) && (
          <section className="mb-4 md:mb-8 border border-white/5 bg-zinc-950/40 rounded-sm p-4 sm:p-5 space-y-3">
            <p className="text-zinc-300 text-[11px] sm:text-sm leading-relaxed">{categoryHeaderDetails.intro}</p>
            <p className="text-gold-pure/90 text-[10.5px] sm:text-xs leading-relaxed">{categoryHeaderDetails.deliveryNote}</p>
            {categoryHeaderDetails.categoryId && (
              <div className="flex flex-wrap gap-2 text-[9px] sm:text-[10px] font-mono uppercase tracking-wider">
                <a
                  href={localizedPath('/locations/al-hofuf', isAr ? 'ar' : 'en')}
                  className="border border-white/10 hover:border-gold-pure/40 hover:text-gold-pure text-zinc-400 px-2.5 py-1.5 rounded-xs transition-colors"
                >
                  {isAr ? 'متجر الهفوف والاستلام' : 'Al Hofuf store & pickup'}
                </a>
                <a
                  href={localizedPath('/delivery/al-ahsa', isAr ? 'ar' : 'en')}
                  className="border border-white/10 hover:border-gold-pure/40 hover:text-gold-pure text-zinc-400 px-2.5 py-1.5 rounded-xs transition-colors"
                >
                  {isAr ? 'حالة التوصيل إلى الأحساء' : 'Al Ahsa delivery status'}
                </a>
                <a
                  href={localizedPath('/delivery/dammam', isAr ? 'ar' : 'en')}
                  className="border border-white/10 hover:border-gold-pure/40 hover:text-gold-pure text-zinc-400 px-2.5 py-1.5 rounded-xs transition-colors"
                >
                  {isAr ? 'حالة التوصيل إلى الدمام' : 'Dammam delivery status'}
                </a>
              </div>
            )}
          </section>
        )}

        {/* Dynamic products list grid */}
        {productsLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-1 sm:gap-4 mt-2">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="border border-white/5 bg-zinc-950/40 rounded-sm overflow-hidden animate-pulse">
                <div className="aspect-[4/5] bg-zinc-900/80" />
                <div className="p-3 space-y-2">
                  <div className="h-2.5 w-3/4 bg-zinc-900 rounded" />
                  <div className="h-2 w-1/2 bg-zinc-900 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="text-center py-24 border border-dashed border-white/5 rounded-sm p-8 bg-zinc-950/20">
            <SearchX className="w-10 h-10 text-gold-pure/40 mx-auto mb-4 animate-pulse" />
            <span className="font-display text-sm tracking-widest uppercase text-white block mb-2">
              {t('store.no_matching_curations')}
            </span>
            <p className="text-zinc-500 text-xs max-w-sm mx-auto">
              {t('store.clear_filters_desc')}
            </p>
          </div>
        ) : (
          <motion.div 
            key={activeCategory}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, amount: 0.05 }}
            className="grid grid-cols-2 min-[480px]:grid-cols-3 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-[6px] md:gap-4 lg:gap-5"
          >
            {filteredProducts.map((product, idx) => {
              const hasInWishlist = wishlist.includes(product.id);
              
              return (
                <motion.div
                  key={product.id}
                  variants={{
                    hidden: { opacity: 0, y: 14 },
                    show: {
                      opacity: 1,
                      y: 0,
                      transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1], delay: Math.min(idx * 0.04, 0.2) }
                    }
                  }}
                  onClick={() => onProductSelect(product)}
                  className="group relative bg-zinc-900/40 border border-white/10 rounded-sm p-0 transition-all duration-500 hover:border-gold-pure/30 cursor-pointer flex flex-col justify-between h-full hover:shadow-[0_8px_30px_rgb(0,0,0,0.8)]"
                >
                  {/* Gold hairline that draws in on hover or focus. */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[1px] origin-left scale-x-0 bg-gradient-to-r from-transparent via-gold-pure/70 to-transparent transition-transform duration-500 ease-out group-hover:scale-x-100 rtl:origin-right"
                  />
                  
                   {/* Aspect Ratio Box with zoom state */}
                  <div className={`rounded-t-sm overflow-hidden relative shrink-0 ${
                    product.category === 'market' ? 'aspect-[16/9]' : 'aspect-square'
                  }`}>
                    
                    {/* Floating popular or out of stock badge */}
                    {product.inventory !== undefined && product.inventory <= 0 ? (
                      <span className="absolute top-1.5 left-1.5 sm:top-3 sm:left-3 z-10 text-[6.5px] sm:text-[9px] uppercase font-display tracking-widest text-white bg-zinc-800/90 font-medium px-1.5 py-0.5 sm:px-2.5 sm:py-1 border border-white/10 select-none">
                        {t('store.out_of_stock', { defaultValue: 'Out of Stock' })}
                      </span>
                    ) : product.popular ? (
                      <span className="absolute top-1.5 left-1.5 sm:top-3 sm:left-3 z-10 text-[6.5px] sm:text-[9px] uppercase font-display tracking-widest text-black bg-gold-pure font-bold px-1.5 py-0.5 sm:px-3 sm:py-1 bg-gradient-to-r from-gold-dark to-gold-pure select-none">
                        {t('store.popular_choice')}
                      </span>
                    ) : null}

                    <div className={`w-full h-full transition-transform duration-700 ease-out ${
                      product.category === 'market' ? '' : 'group-hover:scale-[1.03]'
                    }`}>
                      <SafeImage
                        product={product}
                        alt={product.category === 'thobes' ? "ZOAL THOBES & MEN'S WEAR" : getLocalizedProductName(product, i18n.language === 'ar' ? 'ar' : 'en')}
                        className={product.category === 'market' ? "w-full h-full object-contain" : "w-full h-full object-cover"}
                        category={normalizeCategory(product.category)}
                        priority={idx < 6}
                        disableFallback={true}
                      />
                    </div>

                    {/* Interactive Overlay Tools */}
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center space-x-3.5 rtl:space-x-reverse">
                      
                      {/* View Button */}
                      <button
                        onClick={(e) => handleQuickViewOpen(product, e)}
                        className="w-10 h-10 rounded-full bg-white text-black hover:bg-gold-pure hover:text-black duration-300 flex items-center justify-center cursor-pointer shadow-lg"
                        title={t('store.quick_view', { defaultValue: 'Quick Preview' })}
                        aria-label={t('store.quick_view_aria', { name: getLocalizedProductName(product, i18n.language === 'ar' ? 'ar' : 'en'), defaultValue: `Quick preview for ${getLocalizedProductName(product, i18n.language === 'ar' ? 'ar' : 'en')}` })}
                      >
                        <Eye className="w-4 h-4" />
                      </button>

                      {/* Wishlist Button */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleWishlist(product.id);
                        }}
                        className={`w-10 h-10 rounded-full duration-300 flex items-center justify-center cursor-pointer shadow-lg ${
                          hasInWishlist ? 'bg-rose-600 text-white' : 'bg-black/60 text-white hover:bg-white hover:text-black'
                        }`}
                        title={hasInWishlist ? t('store.wishlist_remove', { defaultValue: "Remove from wishlist" }) : t('store.wishlist_add', { defaultValue: "Add to wishlist" })}
                        aria-label={hasInWishlist ? t('store.wishlist_remove_aria', { name: getLocalizedProductName(product, i18n.language === 'ar' ? 'ar' : 'en'), defaultValue: `Remove ${getLocalizedProductName(product, i18n.language === 'ar' ? 'ar' : 'en')} from wishlist` }) : t('store.wishlist_add_aria', { name: getLocalizedProductName(product, i18n.language === 'ar' ? 'ar' : 'en'), defaultValue: `Add ${getLocalizedProductName(product, i18n.language === 'ar' ? 'ar' : 'en')} to wishlist` })}
                        aria-pressed={hasInWishlist}
                      >
                        <Heart className="w-4 h-4 fill-current" />
                      </button>

                      {/* Buy Trigger */}
                      <button
                        disabled={addingId === product.id || successId === product.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          const pid = product.id;
                          if (addingId === pid || successId === pid) return;
                          
                          setAddingId(pid);
                          const opts = getProductOptions(product.category);
                          
                          setTimeout(() => {
                            onAddToCart(product, 1, opts[0]);
                            setAddingId(null);
                            setSuccessId(pid);
                            setTimeout(() => {
                              setSuccessId(null);
                            }, 1500);
                          }, 600);
                        }}
                        className={`w-10 h-10 rounded-full duration-300 flex items-center justify-center cursor-pointer shadow-lg border transition-all ${
                          successId === product.id
                            ? 'bg-[#D4AF37] border-[#D4AF37] text-black shadow-[0_0_12px_rgba(212,175,55,0.45)]'
                            : addingId === product.id
                            ? 'bg-zinc-950 border-white/10 text-zinc-600'
                            : 'bg-black/80 border-white/5 text-white hover:bg-gold-pure hover:border-[#D4AF37] hover:text-black mt-0'
                        }`}
                        title={t('store.add_to_cart_btn', { defaultValue: 'Add to Shopping Bag' })}
                        aria-label={t('store.add_to_cart_aria', { name: getLocalizedProductName(product, i18n.language === 'ar' ? 'ar' : 'en'), defaultValue: `Add ${getLocalizedProductName(product, i18n.language === 'ar' ? 'ar' : 'en')} to shopping bag` })}
                        id={`direct-buy-btn-${product.id}`}
                      >
                        {addingId === product.id ? (
                          <svg className="animate-spin h-4.5 w-4.5 text-[#D4AF37]" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                          </svg>
                        ) : successId === product.id ? (
                          <span className="font-bold text-xs">✓</span>
                        ) : (
                          <ShoppingBag className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                  </div>

                  {/* Card Descriptive details */}
                  <div className="px-2 py-2 sm:px-2.5 sm:py-2 text-left rtl:text-right flex flex-col justify-between flex-grow">
                    <div>
                      <h3 className="font-display font-medium text-[8.5px] sm:text-[11.5px] leading-tight sm:leading-tight uppercase tracking-wider sm:tracking-wider text-white group-hover:text-gold-pure duration-300 line-clamp-2 mb-0 z-10 relative">
                        <a
                          href={localizedPath(`/store?product=${encodeURIComponent(product.id)}`, i18n.language === 'ar' ? 'ar' : 'en')}
                          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onProductSelect(product); }}
                          className="hover:text-gold-pure transition-colors"
                        >
                          {getLocalizedProductName(product, i18n.language === 'ar' ? 'ar' : 'en')}
                        </a>
                      </h3>
                      <p className="hidden sm:block text-zinc-500 text-[10px] sm:text-[10.5px] font-sans mt-1 sm:mt-1 line-clamp-2 leading-snug font-light sm:min-h-0">
                        {i18n.language === 'ar'
                          ? arabicProductDescription(product, product.short_description_ar || product.description_ar || t(`products.${product.id}.description`, { defaultValue: product.description }))
                          : (product.shortDescription || product.subDescription || product.description)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between mt-0.5 md:mt-1 pt-0.5 md:pt-1 border-t border-white/5">
                      <span className="text-gold-pure font-sans font-medium text-[8.5px] sm:text-[11px] tracking-wide leading-none tabular-nums-fix">
                        {formatCurrency(product.price)} <span className="text-[6.5px] sm:text-[11px]">{t('app.sar')}</span>
                      </span>
                      {product.rating > 0 && (
                        <div className="flex items-center space-x-1 leading-none">
                          <span className="text-[7.5px] sm:text-[10px] text-zinc-400 font-sans tabular-nums-fix">★ {product.rating}</span>
                        </div>
                      )}
                    </div>
                  </div>

                </motion.div>
              );
            })}
          </motion.div>
        )}

      </div>

      {/* QUICK VIEW INTEGRATION DRAWERS / MODALS */}
      {quickViewProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
          <div className="relative bg-zinc-950 border border-white/10 max-w-2xl w-full rounded-sm overflow-hidden p-6 sm:p-8 shrink-0">
            
            {/* Close Cross */}
            <button
              onClick={() => setQuickViewProduct(null)}
              className="absolute top-4 right-4 p-1.5 text-zinc-400 hover:text-gold-pure transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              
              {/* Image Box */}
              <div className="aspect-square rounded-sm overflow-hidden bg-black border border-white/5 h-[260px]">
                <SafeImage
                  product={quickViewProduct}
                  alt={quickViewProduct.category === 'thobes' ? "ZOAL THOBES & MEN'S WEAR" : getLocalizedProductName(quickViewProduct, i18n.language === 'ar' ? 'ar' : 'en')}
                  className="w-full h-full object-cover"
                  category={normalizeCategory(quickViewProduct.category)}
                  disableFallback={true}
                />
              </div>

              {/* Information Side */}
              <div className="space-y-4 text-left rtl:text-right">
                <div>
                  <span className="text-[8px] uppercase tracking-widest text-gold-pure font-display px-2 py-0.5 border border-gold-pure/20 rounded-full bg-gold-pure/5">
                    {t(`store.category.${quickViewProduct.category}`, { defaultValue: quickViewProduct.category.replace('_', ' ') })}
                  </span>
                  <h3 className="text-white text-base sm:text-lg font-display uppercase tracking-widest font-semibold mt-2">
                    {getLocalizedProductName(quickViewProduct, i18n.language === 'ar' ? 'ar' : 'en')}
                  </h3>
                  <p className="text-gold-pure font-sans text-xs tracking-normal mt-1 tabular-nums-fix">
                    {formatCurrency(quickViewProduct.price)} {t('app.sar')}
                  </p>
                </div>

                <p className="text-zinc-400 text-[10.5px] leading-relaxed">
                  {i18n.language === 'ar' ? (quickViewProduct.short_description_ar || quickViewProduct.description_ar || t(`products.${quickViewProduct.id}.description`, { defaultValue: quickViewProduct.description })) : (quickViewProduct.shortDescription || quickViewProduct.subDescription || quickViewProduct.description)}
                </p>

                {/* Option configurations depending on product type */}
                <div className="space-y-2">
                  <label className="text-[10px] text-zinc-400 uppercase tracking-widest">
                    {t('store.select_premium_setup')}
                  </label>
                  <select
                    value={selectedOption}
                    onChange={(e) => setSelectedOption(e.target.value)}
                    className="w-full bg-black border border-white/5 text-zinc-300 py-2 px-3 text-xs focus:outline-none focus:border-gold-pure/40"
                  >
                    {getProductOptions(quickViewProduct.category).map((opt) => (
                      <option key={opt} value={opt}>
                        {getLocalizedOption(opt)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Confirm actions */}
                <div className="flex gap-2 pt-2">
                  <button
                    disabled={addingId === quickViewProduct.id || successId === quickViewProduct.id}
                    onClick={() => {
                      const pid = quickViewProduct.id;
                      setAddingId(pid);
                      setTimeout(() => {
                        const finalOpt = selectedOption || getProductOptions(quickViewProduct.category)[0] || 'Standard';
                        onAddToCart(quickViewProduct, 1, finalOpt);
                        setAddingId(null);
                        setSuccessId(pid);
                        setTimeout(() => {
                          setSuccessId(null);
                          setQuickViewProduct(null);
                        }, 1600);
                      }, 750);
                    }}
                    className={`flex-grow py-2.5 font-display text-[9.5px] font-semibold uppercase tracking-widest rounded-xs transition-all duration-300 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-90 ${
                      successId === quickViewProduct.id
                        ? 'bg-[#D4AF37] text-black shadow-[0_0_12px_rgba(212,175,55,0.35)]'
                        : addingId === quickViewProduct.id
                        ? 'bg-zinc-900 border border-white/5 text-zinc-500 cursor-not-allowed'
                        : 'bg-gradient-to-r from-gold-dark to-gold-pure text-black hover:scale-[1.01]'
                    }`}
                  >
                    {addingId === quickViewProduct.id ? (
                      <>
                        <svg className="animate-spin h-3.5 w-3.5 text-[#D4AF37]" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        <span>{t('product_detail.adding')}</span>
                      </>
                    ) : successId === quickViewProduct.id ? (
                      <span>{t('product_detail.added_label')}</span>
                    ) : (
                      <span>{t('store.add_to_cart', { defaultValue: 'ADD TO SHOPPING BAG' })}</span>
                    )}
                  </button>
                  <button
                    onClick={() => {
                      onProductSelect(quickViewProduct);
                      setQuickViewProduct(null);
                    }}
                    className="px-4 py-2.5 border border-white/10 hover:border-gold-pure/30 text-white rounded-xs text-[9.5px] uppercase font-display tracking-widest cursor-pointer"
                  >
                    {t('store.details')}
                  </button>
                </div>

              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
});
