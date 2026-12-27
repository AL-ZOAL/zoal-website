import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Heart,
  Info,
  MessageCircle,
  Minus,
  Plus,
  RotateCcw,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  X,
  ZoomIn,
} from 'lucide-react';
import { Product, ProductVariant, Order } from '../types';
import { useTranslation } from 'react-i18next';
import { SafeImage, resolveProductImage, useGlobalProducts } from '../imageRegistry';
import { formatCurrency, arabicProductDescription } from '../utils';
import { isProductRowPublic } from '../lib/productVisibility';

interface ProductDetailProps {
  product: Product;
  onBack: () => void;
  onAddToCart: (product: Product, quantity: number, option?: string) => void;
  onToggleWishlist: (productId: string) => void;
  wishlist: string[];
  setCurrentPage: (page: string) => void;
  onProductSelect: (p: Product) => void;
  currentUser: any;
  orders: Order[];
}

type DetailTab = 'description' | 'details' | 'shipping';

const SPACE_NUMBER: Record<string, string> = {
  coffee: '01',
  bakery: '02',
  market: '03',
  fashion: '04',
  thobes: '05',
};

const WHATSAPP_PHONE = '966567699315';
const RECENTLY_VIEWED_KEY = 'zoal_recently_viewed_products';

const OPTION_LABELS_AR: Record<string, string> = {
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
  'Standard Luxury Pack': 'عبوة فاخرة',
};

const localizeOption = (option: string, isAr: boolean) =>
  isAr ? (OPTION_LABELS_AR[option] || option) : option;

const decodeEntities = (value: unknown): string => {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value)
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .trim();
};

const plainText = (value: unknown): string => {
  if (Array.isArray(value)) {
    return value.map((item) => decodeEntities(item)).filter(Boolean).join(', ');
  }
  return decodeEntities(value);
};

const firstText = (...values: unknown[]): string => {
  for (const value of values) {
    const text = typeof value === 'string' ? value.trim() : '';
    if (text) return text;
  }
  return '';
};

const positivePrice = (sale: unknown, regular: unknown): number => {
  const saleNumber = Number(sale);
  if (Number.isFinite(saleNumber) && saleNumber > 0) return saleNumber;
  const regularNumber = Number(regular);
  return Number.isFinite(regularNumber) && regularNumber > 0 ? regularNumber : 0;
};

const variantLabelFor = (variant: ProductVariant): string => {
  const parts = [variant.size, variant.color, variant.weight, variant.volume, variant.flavor, variant.packSize]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : (variant.sku || 'Standard');
};

const isPublicProduct = (item: Product | null | undefined): item is Product =>
  !!item && isProductRowPublic({ data: item });

const fallbackOptionsFor = (category: string): string[] => {
  switch (category) {
    case 'coffee': return ['Whole Beans', 'Infused Ground', 'Fine Roasted Espresso'];
    case 'bakery': return ['Fresh Baked Daily Lot', 'Sealed Presentation Pack'];
    case 'market': return ['Standard Burlap Bag', 'Hermetically Sealed Tin (+0.00 SAR)'];
    case 'fashion': return ['Standard Fit drape (4.5m)', 'Premium Presentation Box (+0.00 SAR)'];
    case 'thobes': return ['Standard Fit', 'Tailored Fit (+0.00 SAR)'];
    default: return ['Standard Luxury Pack'];
  }
};

export default function ProductDetail({
  product,
  onBack,
  onAddToCart,
  onToggleWishlist,
  wishlist,
  setCurrentPage,
  onProductSelect,
}: ProductDetailProps) {
  const { t, i18n } = useTranslation();
  const isAr = String(i18n.language || '').toLowerCase().startsWith('ar');
  const allProducts = useGlobalProducts();

  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [selectedOption, setSelectedOption] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [buttonState, setButtonState] = useState<'idle' | 'adding' | 'success'>('idle');
  const [activeTab, setActiveTab] = useState<DetailTab>('description');
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied' | 'shared' | 'failed'>('idle');
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>([]);
  const [isAtPageEnd, setIsAtPageEnd] = useState(false);

  const addLockRef = useRef(false);
  const buyNowLockRef = useRef(false);
  const addTimerRef = useRef<number | null>(null);
  const addSuccessTimerRef = useRef<number | null>(null);
  const shareTimerRef = useRef<number | null>(null);
  const lightboxCloseRef = useRef<HTMLButtonElement>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const clearAddTimers = useCallback(() => {
    if (addTimerRef.current !== null) window.clearTimeout(addTimerRef.current);
    if (addSuccessTimerRef.current !== null) window.clearTimeout(addSuccessTimerRef.current);
    addTimerRef.current = null;
    addSuccessTimerRef.current = null;
  }, []);

  useEffect(() => () => {
    clearAddTimers();
    if (shareTimerRef.current !== null) window.clearTimeout(shareTimerRef.current);
  }, [clearAddTimers]);

  const galleryImages = useMemo(() => {
    const raw = [
      ...(Array.isArray(product.images) ? product.images : []),
      ...(Array.isArray(product.images360) ? product.images360 : []),
    ];
    const seen = new Set<string>();
    const cleaned: string[] = [];
    raw.forEach((entry) => {
      const url = typeof entry === 'string' ? entry.trim() : '';
      if (url && !seen.has(url)) {
        seen.add(url);
        cleaned.push(url);
      }
    });
    if (cleaned.length === 0) cleaned.push(resolveProductImage(product, undefined, false));
    return cleaned;
  }, [product]);

  const safeActiveIndex = Math.min(Math.max(activeIndex, 0), Math.max(galleryImages.length - 1, 0));
  const activeImage = galleryImages[safeActiveIndex] || resolveProductImage(product, undefined, false);

  const categoryLabel = t(`store.category.${product.category}`, {
    defaultValue: String(product.category || '').replace('_', ' '),
  });
  const spaceNumber = SPACE_NUMBER[product.category] || '';

  const localizedName = isAr
    ? firstText(product.title_ar, product.nameAr, product.name_ar, t(`products.${product.id}.name`, { defaultValue: '' }), product.name)
    : firstText(product.nameEn, product.name, product.nameAr);

  const englishDescription = firstText(
    product.story,
    product.description,
    product.subDescription,
    product.shortDescription
  );
  const localizedDescription = isAr
    ? arabicProductDescription(
        product,
        firstText(product.description_ar, product.story, product.description, product.subDescription, product.shortDescription)
      )
    : englishDescription;

  const localizedSubtitle = isAr
    ? arabicProductDescription(
        product,
        firstText(product.short_description_ar, product.shortDescription, product.subDescription, product.story, product.description)
      )
    : firstText(product.shortDescription, product.subDescription, product.story, product.description);

  const highlights = typeof product.highlights === 'string' ? decodeEntities(product.highlights) : '';

  const resolvedSpecifications = useMemo(() => {
    if (isAr && product.specifications_ar) {
      if (typeof product.specifications_ar === 'string') {
        try {
          const parsed = JSON.parse(product.specifications_ar);
          return parsed && typeof parsed === 'object' ? parsed : { 'المواصفات': product.specifications_ar };
        } catch {
          return { 'المواصفات': product.specifications_ar };
        }
      }
      return product.specifications_ar;
    }
    return product.specifications || {};
  }, [product, isAr]);

  const resolvedMaterials = useMemo(() => {
    if (isAr) {
      return plainText(firstText(product.materialsAr, product.materials_ar, product.materials, product.reusableAttributes?.material));
    }
    return plainText(firstText(product.materials, product.materialsAr, product.materials_ar, product.reusableAttributes?.material));
  }, [product, isAr]);

  const resolvedIngredients = useMemo(() => plainText(product.ingredients), [product]);

  const resolvedCare = useMemo(() => {
    if (isAr) {
      return plainText(firstText(product.careInstructionsAr, product.care_instructions_ar, product.careInstructions, product.directions));
    }
    return plainText(firstText(product.careInstructions, product.directions));
  }, [product, isAr]);

  const resolvedStorage = useMemo(() => {
    if (isAr) {
      return plainText(firstText(product.storageInstructionsAr, product.storageInstructions, product.reusableAttributes?.storageCondition));
    }
    return plainText(firstText(product.storageInstructions, product.reusableAttributes?.storageCondition));
  }, [product, isAr]);

  const detailRows = useMemo(() => {
    const rows: Array<{ label: string; value: string }> = [];
    const seen = new Set<string>();
    const addRow = (label: string, value: unknown) => {
      const text = decodeEntities(value);
      if (!text || seen.has(label)) return;
      seen.add(label);
      rows.push({ label, value: text });
    };

    addRow(t('product_detail.category'), categoryLabel);
    addRow(t('product_detail.brand'), product.brand);
    addRow(t('product_detail.sku'), product.sku);
    addRow(t('product_detail.barcode'), product.barcode);
    addRow(t('product_detail.collection'), product.collection);
    addRow(t('product_detail.product_type'), product.productType);
    addRow(t('product_detail.country_of_origin'), product.countryOfOrigin);
    addRow(t('product_detail.weight'), product.reusableAttributes?.weight);
    addRow(t('product_detail.volume'), product.reusableAttributes?.volume);
    addRow(t('product_detail.size'), product.reusableAttributes?.size);
    addRow(t('product_detail.color'), product.reusableAttributes?.color);
    addRow(t('product_detail.packaging'), product.reusableAttributes?.packagingType);
    addRow(t('product_detail.shelf_life'), product.reusableAttributes?.shelfLife || product.shelfLife);
    addRow(t('product_detail.storage'), resolvedStorage);
    addRow(t('product_detail.manufacturer'), product.manufacturer);
    addRow(t('product_detail.importer'), product.importer);

    if (resolvedSpecifications && typeof resolvedSpecifications === 'object') {
      Object.entries(resolvedSpecifications).forEach(([key, value]) => addRow(decodeEntities(key), value));
    }
    return rows;
  }, [product, resolvedSpecifications, resolvedStorage, categoryLabel, t]);

  const detailSections = useMemo(() => {
    const sections: Array<{ title: string; content: string }> = [];
    if (resolvedMaterials) sections.push({ title: t('product_detail.materials'), content: resolvedMaterials });
    if (resolvedIngredients) sections.push({ title: t('product_detail.ingredients'), content: resolvedIngredients });
    if (resolvedCare) sections.push({ title: t('product_detail.care_instructions'), content: resolvedCare });
    if (product.warnings) sections.push({ title: t('product_detail.warnings'), content: decodeEntities(product.warnings) });
    return sections;
  }, [resolvedMaterials, resolvedIngredients, resolvedCare, product.warnings, t]);

  const hasDetails = detailRows.length > 0 || detailSections.length > 0;

  const approvedReviews = useMemo(
    () =>
      (Array.isArray(product.reviews) ? product.reviews : []).filter((review: any) => {
        const approved = review?.approved === true || review?.is_approved === true;
        return approved && String(review?.comment || '').trim() !== '' && Number(review?.rating) > 0;
      }),
    [product]
  );

  const averageRating = approvedReviews.length > 0
    ? approvedReviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) / approvedReviews.length
    : 0;

  const optionList = useMemo(() => {
    const variants = Array.isArray(product.variantsList)
      ? product.variantsList.filter(
          (variant) => variant && String(variant.status || 'Active').trim().toLowerCase() !== 'inactive'
        )
      : [];
    if (variants.length > 0) {
      return variants.map((variant) => {
        const label = variantLabelFor(variant);
        return { value: label, label, available: Number(variant.stock || 0) > 0, variant: variant as ProductVariant | null };
      });
    }
    return fallbackOptionsFor(String(product.category)).map((option) => ({
      value: option,
      label: localizeOption(option, isAr),
      available: true,
      variant: null as ProductVariant | null,
    }));
  }, [product, isAr]);

  const initialOptionValue = optionList.find((option) => option.available)?.value || optionList[0]?.value || '';
  const selectedOptionEntry = optionList.find((option) => option.value === selectedOption) || optionList[0];
  const selectedVariant = selectedOptionEntry?.variant || null;

  const regularPrice = selectedVariant ? Number(selectedVariant.price || 0) : Number(product.price || 0);
  const unitPrice = selectedVariant
    ? positivePrice(selectedVariant.salePrice, selectedVariant.price ?? product.price)
    : positivePrice(product.salePrice, product.price);
  const originalPrice = selectedVariant
    ? (selectedVariant.salePrice && Number(selectedVariant.salePrice) > 0 && Number(selectedVariant.salePrice) < regularPrice ? regularPrice : null)
    : (product.salePrice && Number(product.salePrice) > 0 && Number(product.salePrice) < regularPrice ? regularPrice : null);
  const discountPercent = originalPrice && originalPrice > unitPrice
    ? Math.round(((originalPrice - unitPrice) / originalPrice) * 100)
    : 0;

  const rawStock = selectedVariant ? Number(selectedVariant.stock ?? 0) : Number(product.inventory ?? 0);
  const selectedStock = Number.isFinite(rawStock) ? Math.max(0, rawStock) : 0;
  const lowStockThreshold = Number(product.lowStockThreshold) > 0 ? Number(product.lowStockThreshold) : 5;
  const isOutOfStock = selectedStock <= 0;
  const isLowStock = selectedStock > 0 && selectedStock <= lowStockThreshold;

  const stockLabel = isOutOfStock
    ? t('product_detail.out_of_stock')
    : isLowStock
      ? t('product_detail.only_left', { count: selectedStock })
      : t('product_detail.in_stock');

  const taxLabel = String(product.taxClass || product.vatClass || '');
  const hasStandardVat = unitPrice > 0 && /15|standard|قياسي/i.test(taxLabel);
  const vatAmount = hasStandardVat ? unitPrice - unitPrice / 1.15 : 0;
  const vatText = hasStandardVat
    ? t('product_detail.vat_included', { amount: formatCurrency(vatAmount) })
    : '';

  const deliveryDays = Number(product.deliveryDays);
  const deliveryLine = Number.isFinite(deliveryDays) && deliveryDays > 0
    ? t('product_detail.estimated_delivery', { count: deliveryDays })
    : t('product_detail.delivery_at_checkout');

  const isWishlisted = wishlist.includes(product.id);

  const cartProduct = useMemo<Product>(() => {
    if (!selectedVariant) return product;
    const next: Product = { ...product, price: unitPrice, inventory: selectedStock };
    if (selectedVariant.salePrice && Number(selectedVariant.salePrice) > 0 && Number(selectedVariant.salePrice) < Number(selectedVariant.price || 0)) {
      next.salePrice = Number(selectedVariant.salePrice);
    } else {
      delete next.salePrice;
    }
    return next;
  }, [product, selectedVariant, selectedStock, unitPrice]);

  const relatedProducts = useMemo(() => {
    const eligible = allProducts.filter(
      (item) => item && item.id !== product.id && item.category === product.category && isPublicProduct(item)
    );
    const recommended = eligible.filter((item) => item.isRecommended || item.is_recommended);
    return [...recommended, ...eligible.filter((item) => !recommended.includes(item))].slice(0, 6);
  }, [allProducts, product.category, product.id]);

  const recentlyViewedProducts = useMemo(() => {
    const list: Product[] = [];
    for (const id of recentlyViewedIds) {
      if (id === product.id) continue;
      const match = allProducts.find((item) => item.id === id);
      if (match && isPublicProduct(match)) list.push(match);
      if (list.length >= 4) break;
    }
    return list;
  }, [allProducts, product.id, recentlyViewedIds]);

  const tabs = useMemo(() => [
    { id: 'description' as DetailTab, label: t('product_detail.tab_description') },
    { id: 'details' as DetailTab, label: t('product_detail.tab_details') },
    { id: 'shipping' as DetailTab, label: t('product_detail.tab_shipping') },
  ], [t]);

  // Reset all product-specific state when navigating to another product.
  useEffect(() => {
    clearAddTimers();
    addLockRef.current = false;
    buyNowLockRef.current = false;
    setSelectedOption(initialOptionValue);
    setQuantity(1);
    setActiveIndex(0);
    setLightboxOpen(false);
    setButtonState('idle');
    setActiveTab('description');
    setShareStatus('idle');
  }, [product.id, initialOptionValue, clearAddTimers]);

  useEffect(() => {
    if (selectedStock > 0) {
      setQuantity((previous) => Math.min(previous, selectedStock));
    }
  }, [selectedStock]);

  // Keep recently viewed products in local storage only; no account data is stored.
  useEffect(() => {
    let previous: string[] = [];
    try {
      const raw = localStorage.getItem(RECENTLY_VIEWED_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        previous = parsed.filter((id): id is string => typeof id === 'string');
      }
    } catch {
      previous = [];
    }
    setRecentlyViewedIds(previous.filter((id) => id !== product.id));
    try {
      const next = [product.id, ...previous.filter((id) => id !== product.id)].slice(0, 8);
      localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage access failures.
    }
  }, [product.id]);

  useEffect(() => {
    const footer = document.querySelector('footer');
    if (!footer || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => setIsAtPageEnd(entries.some((entry) => entry.isIntersecting)),
      { threshold: 0 }
    );
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  // Lightbox: lock page scroll, support Escape and arrow keys, restore focus on close.
  useEffect(() => {
    if (!lightboxOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => lightboxCloseRef.current?.focus(), 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setLightboxOpen(false);
        return;
      }
      if (galleryImages.length <= 1) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        setActiveIndex((previous) => {
          const length = galleryImages.length;
          const current = Math.min(Math.max(previous, 0), length - 1);
          const forward = event.key === 'ArrowRight' ? !isAr : isAr;
          return (current + (forward ? 1 : -1) + length) % length;
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      window.setTimeout(() => lastFocusedRef.current?.focus(), 0);
    };
  }, [lightboxOpen, galleryImages.length, isAr]);

  const openLightbox = () => {
    lastFocusedRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setLightboxOpen(true);
  };

  const closeLightbox = () => setLightboxOpen(false);

  const goPrev = () => {
    if (galleryImages.length <= 1) return;
    setActiveIndex((previous) => {
      const current = Math.min(Math.max(previous, 0), galleryImages.length - 1);
      return (current - 1 + galleryImages.length) % galleryImages.length;
    });
  };

  const goNext = () => {
    if (galleryImages.length <= 1) return;
    setActiveIndex((previous) => {
      const current = Math.min(Math.max(previous, 0), galleryImages.length - 1);
      return (current + 1) % galleryImages.length;
    });
  };

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = index;
    if (event.key === 'ArrowRight') nextIndex = isAr ? index - 1 : index + 1;
    else if (event.key === 'ArrowLeft') nextIndex = isAr ? index + 1 : index - 1;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    else return;
    event.preventDefault();
    nextIndex = (nextIndex + tabs.length) % tabs.length;
    setActiveTab(tabs[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  };

  const handleAddToCartClick = () => {
    if (buttonState !== 'idle' || isOutOfStock || addLockRef.current) return;
    addLockRef.current = true;
    setButtonState('adding');
    const finalOption = selectedOption || selectedOptionEntry?.value || 'Standard';
    onAddToCart(cartProduct, quantity, finalOption);

    clearAddTimers();
    addTimerRef.current = window.setTimeout(() => {
      setButtonState('success');
      addSuccessTimerRef.current = window.setTimeout(() => {
        setButtonState('idle');
        addLockRef.current = false;
      }, 1400);
    }, 260);
  };

  const handleBuyNow = () => {
    if (isOutOfStock || buyNowLockRef.current) return;
    buyNowLockRef.current = true;
    const finalOption = selectedOption || selectedOptionEntry?.value || 'Standard';
    sessionStorage.setItem('zoal_checkout_source', 'buy-now');
    sessionStorage.setItem('zoal_checkout_product', JSON.stringify(cartProduct));
    onAddToCart(cartProduct, quantity, finalOption);
    onBack();
    setCurrentPage('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openWhatsApp = (intent: 'inquiry' | 'restock' = 'inquiry') => {
    const optionLabel = selectedOption ? localizeOption(selectedOption, isAr) : '';
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const lines = isAr
      ? [
          intent === 'restock'
            ? 'مرحباً متجر زول، أرغب في معرفة موعد توفر هذا المنتج:'
            : 'مرحباً متجر زول، لدي استفسار عن هذا المنتج:',
          `المنتج: ${localizedName}`,
          product.sku ? `رمز المنتج: ${product.sku}` : '',
          optionLabel ? `الخيار: ${optionLabel}` : '',
          `الكمية: ${quantity}`,
          url ? `الرابط: ${url}` : '',
        ].filter(Boolean)
      : [
          intent === 'restock'
            ? 'Hello ZOAL store, I would like to know when this product is back in stock:'
            : 'Hello ZOAL store, I have a question about this product:',
          `Product: ${localizedName}`,
          product.sku ? `SKU: ${product.sku}` : '',
          optionLabel ? `Option: ${optionLabel}` : '',
          `Quantity: ${quantity}`,
          url ? `Link: ${url}` : '',
        ].filter(Boolean);
    window.open(
      `https://api.whatsapp.com/send?phone=${WHATSAPP_PHONE}&text=${encodeURIComponent(lines.join('\n'))}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const handleShare = async () => {
    if (shareTimerRef.current !== null) window.clearTimeout(shareTimerRef.current);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: localizedName,
          text: localizedSubtitle || localizedName,
          url: window.location.href,
        });
        setShareStatus('shared');
      } else {
        await navigator.clipboard.writeText(window.location.href);
        setShareStatus('copied');
      }
    } catch (error: any) {
      if (error?.name === 'AbortError') return;
      setShareStatus('failed');
    }
    shareTimerRef.current = window.setTimeout(() => setShareStatus('idle'), 2200);
  };

  const shareLabel = shareStatus === 'copied'
    ? t('product_detail.share_copied')
    : shareStatus === 'shared'
      ? t('product_detail.share_success')
      : shareStatus === 'failed'
        ? t('product_detail.share_failed')
        : t('product_detail.share');

  const shippingHref = isAr ? '/ar/shipping-policy' : '/shipping-policy';
  const returnsHref = isAr ? '/ar/return-refund-policy' : '/return-refund-policy';
  const showStickyBar = !lightboxOpen && !isAtPageEnd;

  const selectRelatedProduct = (item: Product) => {
    onProductSelect(item);
    const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  const renderProductRail = (items: Product[], keyPrefix: string) => (
    <div className={`flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:grid md:gap-6 md:overflow-visible md:pb-0 ${items.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
      {items.map((item) => (
        <RelatedProductCard
          key={`${keyPrefix}-${item.id}`}
          rel={item}
          onProductSelect={selectRelatedProduct}
          onAddToCart={onAddToCart}
          formatCurrency={formatCurrency}
          t={t}
          isAr={isAr}
          className="w-[70vw] max-w-[260px] shrink-0 snap-start sm:w-[230px] md:w-auto md:max-w-none"
        />
      ))}
    </div>
  );

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="min-h-screen overflow-x-hidden bg-black pb-[calc(7.25rem+env(safe-area-inset-bottom,0px))] pt-[68px] text-white sm:pt-[92px] lg:pb-16 lg:pt-[104px]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-4 sm:mb-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-sm px-1 font-display text-[11px] uppercase tracking-[0.18em] text-zinc-400 transition-colors hover:text-[#E8C766] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37]"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            <span>{t('product_detail.back')}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-12 md:gap-8 lg:gap-12">
          {/* Gallery */}
          <div className="min-w-0 space-y-3 md:col-span-6">
            <button
              type="button"
              onClick={openLightbox}
              aria-label={t('product_detail.open_gallery')}
              aria-haspopup="dialog"
              className="group relative block aspect-[4/5] w-full cursor-zoom-in overflow-hidden rounded-sm border border-white/10 bg-[#050505] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] focus-visible:ring-offset-2 focus-visible:ring-offset-black lg:aspect-square"
            >
              <SafeImage
                src={activeImage}
                alt={localizedName}
                category={product.category}
                forceCover
                priority
                disableFallback={false}
                width={900}
                height={1125}
                className="h-full w-full object-cover transition-transform duration-500 motion-reduce:transition-none group-hover:scale-[1.02]"
                containerClassName="absolute inset-0 h-full w-full"
              />
              <span className="pointer-events-none absolute bottom-3 end-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white/90 backdrop-blur-md">
                <ZoomIn className="h-3.5 w-3.5 text-[#E8C766]" aria-hidden="true" />
                <span className="hidden sm:inline">{t('product_detail.open_gallery')}</span>
              </span>
            </button>

            {galleryImages.length > 1 && (
              <div className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {galleryImages.map((image, index) => (
                  <button
                    key={`${image}-${index}`}
                    type="button"
                    onClick={() => setActiveIndex(index)}
                    aria-label={t('product_detail.view_image', { count: index + 1 })}
                    aria-current={index === safeActiveIndex ? 'true' : undefined}
                    className={`relative h-16 w-16 shrink-0 snap-start overflow-hidden rounded-sm border bg-[#050505] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37] sm:h-20 sm:w-20 ${
                      index === safeActiveIndex
                        ? 'border-[#D4AF37]'
                        : 'border-white/10 opacity-65 hover:border-white/30 hover:opacity-100'
                    }`}
                  >
                    <SafeImage
                      src={image}
                      alt={`${localizedName} ${index + 1}`}
                      category={product.category}
                      forceCover
                      disableFallback={false}
                      width={160}
                      height={160}
                      className="h-full w-full object-cover"
                      containerClassName="absolute inset-0 h-full w-full"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Purchase panel */}
          <div className="min-w-0 space-y-5 md:col-span-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {spaceNumber && (
                  <span className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/[0.06] px-2.5 py-1 font-mono text-[10px] font-semibold tracking-[0.16em] text-[#E8C766] tabular-nums">
                    <span>{spaceNumber}</span>
                    <span className="h-3 w-px bg-[#D4AF37]/30" aria-hidden="true" />
                    <span className="font-display uppercase tracking-[0.16em]">{categoryLabel}</span>
                  </span>
                )}
                {!spaceNumber && (
                  <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-display text-[10px] uppercase tracking-[0.16em] text-zinc-300">
                    {categoryLabel}
                  </span>
                )}
                {product.collection && (
                  <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400">
                    {product.collection}
                  </span>
                )}
              </div>

              <h1
                className={`break-words font-display font-semibold text-white ${
                  isAr
                    ? 'text-[1.7rem] leading-[1.35] tracking-normal sm:text-4xl'
                    : 'text-2xl uppercase leading-tight tracking-[0.04em] sm:text-4xl'
                }`}
              >
                {localizedName}
              </h1>

              {localizedSubtitle && localizedSubtitle !== localizedName && (
                <p className="line-clamp-2 font-sans text-sm leading-7 text-zinc-300 sm:text-[15px]">
                  {localizedSubtitle}
                </p>
              )}

              {approvedReviews.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1" aria-hidden="true">
                    {Array.from({ length: 5 }).map((_, index) => (
                      <Star
                        key={index}
                        className={`h-3.5 w-3.5 ${
                          index < Math.round(averageRating) ? 'fill-current text-[#E8C766]' : 'text-zinc-700'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="font-sans text-[11px] text-zinc-400 tabular-nums">
                    {averageRating.toFixed(1)} / 5.0 · {t('product_detail.based_on_reviews', { count: approvedReviews.length })}
                  </span>
                </div>
              ) : (
                <p className="font-sans text-[11px] text-zinc-500">{t('product_detail.no_reviews_yet')}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-sans text-3xl font-medium tracking-tight text-white tabular-nums sm:text-4xl">
                  {formatCurrency(unitPrice)} <span className="text-base text-[#E8C766] sm:text-lg">{t('app.sar')}</span>
                </span>
                {originalPrice && (
                  <span className="font-sans text-sm text-zinc-500 line-through tabular-nums">
                    {formatCurrency(originalPrice)} {t('app.sar')}
                  </span>
                )}
                {discountPercent > 0 && (
                  <span className="rounded-full border border-rose-500/30 bg-rose-950/25 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-200 tabular-nums">
                    -{discountPercent}%
                  </span>
                )}
              </div>
              {vatText && (
                <p className="flex items-center gap-1.5 font-sans text-[11px] leading-5 text-zinc-500">
                  <Info className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                  <span>{vatText}</span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-display text-[10px] font-semibold uppercase tracking-[0.14em] ${
                  isOutOfStock
                    ? 'border-rose-500/30 bg-rose-950/25 text-rose-200'
                    : isLowStock
                      ? 'border-amber-400/30 bg-amber-950/25 text-amber-200'
                      : 'border-emerald-500/25 bg-emerald-950/20 text-emerald-300'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isOutOfStock ? 'bg-rose-400' : isLowStock ? 'bg-amber-300' : 'bg-emerald-400'
                  }`}
                  aria-hidden="true"
                />
                {stockLabel}
              </span>
              {product.sku && (
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 tabular-nums">
                  {t('product_detail.sku')}: {product.sku}
                </span>
              )}
            </div>

            {isOutOfStock && (
              <div className="space-y-2 rounded-sm border border-rose-500/25 bg-rose-950/15 p-4">
                <p className="flex items-center gap-2 font-display text-[11px] uppercase tracking-[0.16em] text-rose-200">
                  <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {t('product_detail.restock_title')}
                </p>
                <p className="font-sans text-xs leading-6 text-zinc-400">{t('product_detail.restock_desc')}</p>
                <button
                  type="button"
                  onClick={() => openWhatsApp('restock')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-sm font-display text-[11px] font-bold uppercase tracking-[0.16em] text-[#E8C766] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37]"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  {t('product_detail.ask_on_whatsapp')}
                </button>
              </div>
            )}

            {optionList.length > 1 && (
              <div className="space-y-2.5 border-t border-white/5 pt-4">
                <span id="pdp-options-label" className="block font-display text-[11px] uppercase tracking-[0.18em] text-white">
                  {t('product_detail.choose_option')}
                </span>
                <div role="group" aria-labelledby="pdp-options-label" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {optionList.map((option) => {
                    const isSelected = selectedOption === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        disabled={!option.available}
                        onClick={() => setSelectedOption(option.value)}
                        aria-pressed={isSelected}
                        title={!option.available ? t('product_detail.out_of_stock') : undefined}
                        className={`flex min-h-[44px] items-center justify-between gap-2 rounded-sm border px-3.5 py-2.5 text-start font-sans text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37] ${
                          !option.available
                            ? 'cursor-not-allowed border-white/5 bg-black/40 text-zinc-600 line-through'
                            : isSelected
                              ? 'border-[#D4AF37] bg-[#D4AF37]/[0.07] font-medium text-white'
                              : 'border-white/10 bg-[#050505] text-zinc-400 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        <span className="min-w-0 break-words">{option.label}</span>
                        {!option.available ? (
                          <span className="shrink-0 font-display text-[9px] uppercase tracking-[0.12em] text-rose-300/80 no-underline">
                            {t('product_detail.out_of_stock')}
                          </span>
                        ) : isSelected ? (
                          <Check className="h-4 w-4 shrink-0 text-[#E8C766]" aria-hidden="true" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-4 pt-1">
              <span id="pdp-qty-label" className="font-display text-[11px] uppercase tracking-[0.18em] text-white">
                {t('product_detail.quantity')}
              </span>
              <div role="group" aria-labelledby="pdp-qty-label" className="flex h-11 items-center rounded-sm border border-white/10 bg-[#050505]">
                <button
                  type="button"
                  onClick={() => setQuantity((previous) => Math.max(1, previous - 1))}
                  disabled={isOutOfStock || quantity <= 1}
                  aria-label={t('product_detail.decrease_quantity')}
                  className="inline-flex h-11 w-11 items-center justify-center text-zinc-300 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37]"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="min-w-[2.5rem] px-2 text-center font-sans text-sm font-medium text-white tabular-nums" aria-live="polite">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((previous) => Math.min(Math.max(1, selectedStock), previous + 1))}
                  disabled={isOutOfStock || quantity >= Math.max(1, selectedStock)}
                  aria-label={t('product_detail.increase_quantity')}
                  className="inline-flex h-11 w-11 items-center justify-center text-zinc-300 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="space-y-2.5 border-t border-white/5 pt-4">
              <button
                id="product-detail-add-to-bag-button"
                type="button"
                disabled={isOutOfStock || buttonState !== 'idle'}
                onClick={handleAddToCartClick}
                className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-sm px-4 font-display text-xs font-bold uppercase tracking-[0.18em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] focus-visible:ring-offset-2 focus-visible:ring-offset-black ${
                  isOutOfStock || buttonState === 'adding'
                    ? 'cursor-not-allowed border border-white/10 bg-zinc-900 text-zinc-400'
                    : buttonState === 'success'
                      ? 'border border-[#D4AF37] bg-[#D4AF37] text-black'
                      : 'border border-[#D4AF37] bg-[#D4AF37] text-black hover:bg-[#e2c258]'
                }`}
              >
                {isOutOfStock ? (
                  <>
                    <X className="h-4 w-4" aria-hidden="true" />
                    <span>{t('product_detail.out_of_stock')}</span>
                  </>
                ) : buttonState === 'adding' ? (
                  <>
                    <span className="h-4 w-4 animate-spin motion-reduce:animate-none rounded-full border-2 border-white/20 border-t-white" aria-hidden="true" />
                    <span>{t('product_detail.adding')}</span>
                  </>
                ) : buttonState === 'success' ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>{t('product_detail.added_short')}</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    <span>{t('product_detail.add_to_cart')}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isOutOfStock}
                onClick={handleBuyNow}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-sm border border-[#D4AF37] px-4 font-display text-xs font-bold uppercase tracking-[0.16em] text-[#E8C766] transition-colors hover:bg-[#D4AF37] hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:cursor-not-allowed disabled:border-white/10 disabled:text-zinc-600 disabled:hover:bg-transparent disabled:hover:text-zinc-600"
              >
                {t('product_detail.buy_now')}
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onToggleWishlist(product.id)}
                  aria-pressed={isWishlisted}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-sm border px-3 py-2.5 font-display text-[10px] font-semibold uppercase tracking-[0.14em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37] ${
                    isWishlisted
                      ? 'border-rose-500/50 bg-rose-950/20 text-rose-300'
                      : 'border-white/10 bg-[#050505] text-zinc-300 hover:border-[#D4AF37]/45 hover:text-[#E8C766]'
                  }`}
                >
                  <Heart className={`h-4 w-4 shrink-0 ${isWishlisted ? 'fill-current' : ''}`} aria-hidden="true" />
                  <span className="truncate">{isWishlisted ? t('product_detail.discard_wishlist') : t('product_detail.wishlist')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-sm border px-3 py-2.5 font-display text-[10px] font-semibold uppercase tracking-[0.14em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37] ${
                    shareStatus === 'failed'
                      ? 'border-rose-500/40 text-rose-300'
                      : 'border-white/10 bg-[#050505] text-zinc-300 hover:border-[#D4AF37]/45 hover:text-[#E8C766]'
                  }`}
                >
                  {shareStatus === 'copied' || shareStatus === 'shared' ? (
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">{shareLabel}</span>
                </button>
              </div>
              <span role="status" aria-live="polite" className="sr-only">
                {shareStatus === 'idle' ? '' : shareLabel}
              </span>

              <button
                type="button"
                onClick={() => openWhatsApp('inquiry')}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-sm px-3 font-display text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-400 transition-colors hover:text-[#E8C766] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37]"
              >
                <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t('product_detail.need_help')}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/5 pt-4 font-sans text-[11px] text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#E8C766]" aria-hidden="true" />
                {t('product_detail.official_store')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 text-[#E8C766]" aria-hidden="true" />
                {deliveryLine}
              </span>
            </div>
          </div>
        </div>

        {/* Description, details, shipping tabs */}
        <section className="mt-10 border-t border-white/10 pt-6 md:mt-16 md:pt-8">
          <div
            role="tablist"
            aria-label={t('product_detail.product_details')}
            className="flex gap-1 overflow-x-auto border-b border-white/10 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {tabs.map((tab, index) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(element) => { tabRefs.current[index] = element; }}
                  type="button"
                  role="tab"
                  id={`pdp-tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`pdp-panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className={`relative min-h-[44px] shrink-0 px-4 py-2.5 font-display text-[11px] uppercase tracking-[0.16em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37] ${
                    selected ? 'text-[#E8C766]' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                  {selected && <span className="absolute inset-x-3 bottom-0 h-0.5 bg-[#D4AF37]" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          <div className="pt-5 md:pt-6">
            {activeTab === 'description' && (
              <div
                role="tabpanel"
                id="pdp-panel-description"
                aria-labelledby="pdp-tab-description"
                className="max-w-3xl space-y-4"
              >
                {localizedDescription ? (
                  <p className="whitespace-pre-line font-sans text-sm leading-7 text-zinc-300 sm:text-[15px] sm:leading-8">
                    {localizedDescription}
                  </p>
                ) : (
                  <p className="font-sans text-sm leading-7 text-zinc-500">{t('product_detail.no_description')}</p>
                )}
                {highlights && (
                  <div className="rounded-sm border border-white/10 bg-[#050505] p-4 sm:p-5">
                    <h3 className="mb-2 font-display text-[10px] uppercase tracking-[0.2em] text-[#E8C766]">
                      {t('product_detail.highlights')}
                    </h3>
                    <p className="whitespace-pre-line font-sans text-sm leading-7 text-zinc-300">{highlights}</p>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'details' && (
              <div
                role="tabpanel"
                id="pdp-panel-details"
                aria-labelledby="pdp-tab-details"
              >
                {hasDetails ? (
                  <div className={`grid gap-6 ${detailRows.length > 0 && detailSections.length > 0 ? 'lg:grid-cols-[1.2fr_0.8fr]' : ''}`}>
                    {detailRows.length > 0 && (
                      <dl className="divide-y divide-white/5 border-y border-white/5">
                        {detailRows.map((row) => (
                          <div key={row.label} className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] sm:gap-4">
                            <dt className="font-display text-[10px] uppercase tracking-[0.16em] text-zinc-500">{row.label}</dt>
                            <dd className="font-sans text-sm leading-6 text-zinc-200">{row.value}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    {detailSections.length > 0 && (
                      <div className="space-y-3">
                        {detailSections.map((section) => (
                          <div key={section.title} className="rounded-sm border border-white/10 bg-[#050505] p-4">
                            <h3 className="mb-2 font-display text-[10px] uppercase tracking-[0.2em] text-[#E8C766]">
                              {section.title}
                            </h3>
                            <p className="whitespace-pre-line font-sans text-xs leading-6 text-zinc-300">{section.content}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="font-sans text-sm leading-7 text-zinc-500">{t('product_detail.no_details')}</p>
                )}
              </div>
            )}

            {activeTab === 'shipping' && (
              <div
                role="tabpanel"
                id="pdp-panel-shipping"
                aria-labelledby="pdp-tab-shipping"
                className="grid max-w-4xl grid-cols-1 gap-4 md:grid-cols-2"
              >
                <div className="space-y-2.5 rounded-sm border border-white/10 bg-[#050505] p-4 sm:p-5">
                  <h3 className="flex items-center gap-2 font-display text-xs uppercase tracking-[0.16em] text-white">
                    <Truck className="h-4 w-4 text-[#E8C766]" aria-hidden="true" />
                    {t('product_detail.shipping_title')}
                  </h3>
                  <p className="font-sans text-xs leading-6 text-zinc-300">{deliveryLine}</p>
                  {product.pickup && (
                    <p className="font-sans text-xs leading-6 text-zinc-300">{t('product_detail.pickup_available')}</p>
                  )}
                  <p className="font-sans text-xs leading-6 text-zinc-500">{t('product_detail.shipping_note')}</p>
                  <a
                    href={shippingHref}
                    className="inline-flex min-h-[44px] items-center gap-1.5 font-display text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E8C766] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37]"
                  >
                    {t('product_detail.shipping_policy')}
                    <span aria-hidden="true" className="inline-block rtl:rotate-180">&rarr;</span>
                  </a>
                </div>
                <div className="space-y-2.5 rounded-sm border border-white/10 bg-[#050505] p-4 sm:p-5">
                  <h3 className="flex items-center gap-2 font-display text-xs uppercase tracking-[0.16em] text-white">
                    <RotateCcw className="h-4 w-4 text-[#E8C766]" aria-hidden="true" />
                    {t('product_detail.returns_title')}
                  </h3>
                  <p className="font-sans text-xs leading-6 text-zinc-500">{t('product_detail.returns_note')}</p>
                  <a
                    href={returnsHref}
                    className="inline-flex min-h-[44px] items-center gap-1.5 font-display text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E8C766] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37]"
                  >
                    {t('product_detail.returns_policy')}
                    <span aria-hidden="true" className="inline-block rtl:rotate-180">&rarr;</span>
                  </a>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Approved reviews only */}
        <section className="mt-10 border-t border-white/10 pt-6 md:mt-16 md:pt-8" aria-labelledby="product-reviews-title">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.26em] text-[#D4AF37]">
                {t('product_detail.voices_of_zoal')}
              </span>
              <h2 id="product-reviews-title" className="font-display text-xl font-semibold uppercase tracking-[0.14em] text-white sm:text-2xl">
                {t('product_detail.reviews_title')}
              </h2>
            </div>
            {approvedReviews.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1" aria-hidden="true">
                  {Array.from({ length: 5 }).map((_, index) => (
                    <Star
                      key={index}
                      className={`h-4 w-4 ${
                        index < Math.round(averageRating) ? 'fill-current text-[#E8C766]' : 'text-zinc-700'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-sans text-xs text-zinc-300 tabular-nums">
                  {averageRating.toFixed(1)} / 5.0 · {t('product_detail.based_on_reviews', { count: approvedReviews.length })}
                </span>
              </div>
            )}
          </div>

          {approvedReviews.length === 0 ? (
            <div className="mt-5 flex flex-col items-start gap-1.5 rounded-sm border border-dashed border-white/10 bg-[#050505] p-5 sm:p-6">
              <p className="font-display text-sm uppercase tracking-[0.14em] text-zinc-300">
                {t('product_detail.no_approved_reviews')}
              </p>
              <p className="font-sans text-xs leading-6 text-zinc-500">{t('product_detail.no_reviews_sub')}</p>
              <button
                type="button"
                onClick={() => openWhatsApp('inquiry')}
                className="mt-1 inline-flex min-h-[44px] items-center gap-2 rounded-sm font-display text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E8C766] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                {t('product_detail.share_feedback_whatsapp')}
              </button>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
              {approvedReviews.map((review: any) => (
                <article key={review.id} className="rounded-sm border border-white/10 bg-[#050505] p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1" aria-label={`${review.rating} / 5`}>
                      {Array.from({ length: 5 }).map((_, index) => (
                        <Star
                          key={index}
                          className={`h-3.5 w-3.5 ${
                            index < Math.round(Number(review.rating || 0))
                              ? 'fill-current text-[#E8C766]'
                              : 'text-zinc-700'
                          }`}
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                    <time className="font-mono text-[10px] text-zinc-500 tabular-nums">{review.date}</time>
                  </div>
                  <p className="mt-3 font-sans text-sm leading-7 text-zinc-300">{review.comment}</p>
                  <footer className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/5 pt-3 font-display text-[10px] uppercase tracking-[0.14em] text-zinc-400">
                    <span>{review.reviewerName}</span>
                    {review.verified === true && (
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('product_detail.verified_purchase')}
                      </span>
                    )}
                  </footer>
                </article>
              ))}
            </div>
          )}
        </section>

        {recentlyViewedProducts.length > 0 && (
          <section className="mt-10 border-t border-white/10 pt-6 md:mt-16 md:pt-8" aria-labelledby="recently-viewed-title">
            <h2 id="recently-viewed-title" className="mb-5 font-display text-xl font-semibold uppercase tracking-[0.14em] text-white sm:text-2xl">
              {t('product_detail.recently_viewed')}
            </h2>
            {renderProductRail(recentlyViewedProducts, 'recent')}
          </section>
        )}

        {relatedProducts.length > 0 && (
          <section className="mt-10 border-t border-white/10 pt-6 md:mt-16 md:pt-8" aria-labelledby="related-products-title">
            <h2 id="related-products-title" className="mb-5 font-display text-xl font-semibold uppercase tracking-[0.14em] text-white sm:text-2xl">
              {t('product_detail.related_products')}
            </h2>
            {renderProductRail(relatedProducts, 'related')}
          </section>
        )}

      </div>

      {/* Mobile sticky purchase bar */}
      {showStickyBar && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-black/95 px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] shadow-[0_-10px_30px_rgba(0,0,0,0.55)] backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-7xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <span className="block truncate font-sans text-base font-semibold text-white tabular-nums">
                {formatCurrency(unitPrice)} <span className="text-xs text-[#E8C766]">{t('app.sar')}</span>
              </span>
              <span className="block truncate font-sans text-[10px] text-zinc-400">
                {isOutOfStock ? stockLabel : hasStandardVat ? t('product_detail.vat_short') : stockLabel}
              </span>
            </div>
            {isOutOfStock ? (
              <button
                type="button"
                onClick={() => openWhatsApp('restock')}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-sm border border-[#D4AF37] px-4 font-display text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#E8C766] transition-colors hover:bg-[#D4AF37] hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] focus-visible:ring-offset-2 focus-visible:ring-offset-black"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>{t('product_detail.notify_me')}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={buttonState !== 'idle'}
                onClick={handleAddToCartClick}
                className={`inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-sm border px-4 font-display text-[10.5px] font-bold uppercase tracking-[0.14em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] focus-visible:ring-offset-2 focus-visible:ring-offset-black ${
                  buttonState === 'idle'
                    ? 'border-[#D4AF37] bg-[#D4AF37] text-black hover:bg-[#e2c258]'
                    : 'cursor-not-allowed border-white/10 bg-zinc-900 text-zinc-400'
                }`}
              >
                {buttonState === 'idle' && (
                  <>
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    <span>{t('product_detail.add_to_cart')}</span>
                  </>
                )}
                {buttonState === 'adding' && (
                  <>
                    <span className="h-4 w-4 animate-spin motion-reduce:animate-none rounded-full border-2 border-white/20 border-t-white" aria-hidden="true" />
                    <span>{t('product_detail.adding')}</span>
                  </>
                )}
                {buttonState === 'success' && (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>{t('product_detail.added_short')}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Gallery lightbox */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={localizedName}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/95 p-4 sm:p-8"
          onClick={closeLightbox}
        >
          <button
            ref={lightboxCloseRef}
            type="button"
            onClick={(event) => { event.stopPropagation(); closeLightbox(); }}
            aria-label={t('product_detail.close_gallery')}
            className="absolute top-4 end-4 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white transition-colors hover:border-[#D4AF37] hover:text-[#D4AF37] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>

          {galleryImages.length > 1 && (
            <>
              <button
                type="button"
                onClick={(event) => { event.stopPropagation(); goPrev(); }}
                aria-label={t('product_detail.previous_image')}
                className="absolute start-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white transition-colors hover:border-[#D4AF37] hover:text-[#D4AF37] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] sm:start-6"
              >
                <ChevronLeft className="h-6 w-6 rtl:rotate-180" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={(event) => { event.stopPropagation(); goNext(); }}
                aria-label={t('product_detail.next_image')}
                className="absolute end-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white transition-colors hover:border-[#D4AF37] hover:text-[#D4AF37] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] sm:end-6"
              >
                <ChevronRight className="h-6 w-6 rtl:rotate-180" aria-hidden="true" />
              </button>
            </>
          )}

          <div className="flex flex-col items-center gap-3" onClick={(event) => event.stopPropagation()}>
            <div className="relative h-[min(76vh,820px)] w-[min(86vw,700px)] overflow-hidden rounded-sm border border-white/10 bg-black">
              <SafeImage
                src={activeImage}
                alt={`${localizedName} ${safeActiveIndex + 1}`}
                category={product.category}
                disableFallback={false}
                width={1200}
                height={1500}
                className="h-full w-full object-contain"
                containerClassName="absolute inset-0 h-full w-full"
              />
            </div>
            <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-300 tabular-nums" aria-live="polite">
              {safeActiveIndex + 1} / {galleryImages.length}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface RelatedProductCardProps {
  rel: Product;
  onProductSelect: (product: Product) => void;
  onAddToCart: (product: Product, quantity: number, option?: string) => void;
  formatCurrency: (value: number) => string;
  t: any;
  isAr: boolean;
  className?: string;
}

const RelatedProductCard = React.memo<RelatedProductCardProps>(({
  rel,
  onProductSelect,
  onAddToCart,
  formatCurrency,
  t,
  isAr,
  className = '',
}) => {
  const name = isAr
    ? firstText(rel.title_ar, rel.nameAr, rel.name_ar, t(`products.${rel.id}.name`, { defaultValue: '' }), rel.name)
    : firstText(rel.nameEn, rel.name, rel.nameAr);
  const categoryLabel = t(`store.category.${rel.category}`, {
    defaultValue: String(rel.category || '').replace('_', ' '),
  });
  const price = positivePrice(rel.salePrice, rel.price);
  const outOfStock = Number(rel.inventory ?? 0) <= 0;

  return (
    <article className={className}>
      <button
        type="button"
        onClick={() => onProductSelect(rel)}
        aria-label={t('product_detail.view_product', { name })}
        className="group block w-full rounded-sm text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] focus-visible:ring-offset-2 focus-visible:ring-offset-black"
      >
        <div className="relative aspect-[4/5] w-full overflow-hidden rounded-sm border border-white/10 bg-[#050505]">
          <SafeImage
            src={resolveProductImage(rel, undefined, false)}
            alt={name}
            category={rel.category}
            forceCover
            disableFallback={false}
            width={640}
            height={800}
            className="h-full w-full object-cover transition-transform duration-500 motion-reduce:transition-none group-hover:scale-[1.03]"
            containerClassName="absolute inset-0 h-full w-full"
          />
          {outOfStock && (
            <span className="absolute start-2.5 top-2.5 rounded-full border border-rose-500/30 bg-black/70 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-rose-200">
              {t('product_detail.out_of_stock')}
            </span>
          )}
        </div>
        <div className="mt-3 space-y-1">
          <span className="block font-display text-[9px] uppercase tracking-[0.18em] text-zinc-500">{categoryLabel}</span>
          <h3 className="line-clamp-2 font-display text-sm font-semibold uppercase tracking-[0.08em] text-white transition-colors group-hover:text-[#E8C766]">
            {name}
          </h3>
          <p className="font-sans text-sm text-[#E8C766] tabular-nums">
            {formatCurrency(price)} <span className="text-[11px]">{t('app.sar')}</span>
          </p>
        </div>
      </button>

      <button
        type="button"
        disabled={outOfStock}
        onClick={() => { if (!outOfStock) onAddToCart(rel, 1, 'Standard'); }}
        className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-sm border border-white/10 px-3 py-2.5 font-display text-[10px] font-bold uppercase tracking-[0.16em] text-white transition-colors hover:border-[#D4AF37] hover:bg-[#D4AF37] hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37] disabled:cursor-not-allowed disabled:border-white/5 disabled:text-zinc-600 disabled:hover:bg-transparent disabled:hover:text-zinc-600"
      >
        <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
        {outOfStock ? t('product_detail.out_of_stock') : t('product_detail.quick_add')}
      </button>
    </article>
  );
});

RelatedProductCard.displayName = 'RelatedProductCard';
