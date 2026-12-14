import i18n from './i18n';

// Backend values arrive as codes such as no_eligible_items or WAITING_REVIEW.
// Show them as short plain words instead of raw codes.
export function humanizeStatus(value: unknown): string {
  if (value === null || value === undefined) return '—';
  const text = String(value).trim();
  if (!text) return '—';
  // Leave values that already read well ("Partially Refunded", "Approved") as they are.
  if (!/[_-]/.test(text) && text !== text.toUpperCase()) return text;
  return text
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/^\w/, (c) => c.toUpperCase());
}

export function formatCurrency(amount: number): string {
  // Keep the UI readable when a total is missing: show 0.00, never "NaN".
  // Prices use Latin digits in both languages, as Saudi shops do. The Arabic
  // currency label (ر.س) stays next to the number.
  const value = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

// Short Arabic line for products whose record has no Arabic description yet.
const AR_PRODUCT_DESCRIPTION: Record<string, string> = {
  coffee: 'قهوة مختصة محمّصة بعناية، تُقدَّم على طقوس الضيافة العربية.',
  bakery: 'مخبوزات طازجة يومياً من وصفات بيت زول.',
  market: 'منتجات مختارة من السوق السوداني الأصيل.',
  fashion: 'قطع أنيقة بخامات فاخرة وتفاصيل حرفية.',
  thobes: 'ثوب سوداني أصيل بقماش مريح وخياطة متقنة.'
};

const AR_OPTION_LABELS: Record<string, string> = {
  'Whole Beans': 'حبوب كاملة',
  'Infused Ground': 'مطحونة بنكهة',
  'Fine Roasted Espresso': 'إسبريسو محمّص ناعم',
  'Fresh Baked Daily Lot': 'مخبوز طازج يومياً',
  'Sealed Presentation Pack': 'عبوة تغليف محكمة',
  'Standard Burlap Bag': 'كيس خيش',
  'Hermetically Sealed Tin (+0.00 SAR)': 'علبة معدنية محكمة (+0.00 ر.س)',
  'Standard Fit drape (4.5m)': 'ثوب جاهز (4.5 متر)',
  'Premium Presentation Box (+0.00 SAR)': 'صندوق هدايا فاخر (+0.00 ر.س)',
  'Standard Fit': 'مقاس قياسي',
  'Tailored Fit (+0.00 SAR)': 'خياطة حسب المقاس (+0.00 ر.س)',
  'Standard Luxury Pack': 'عبوة فاخرة'
};

// Product variants are stored in English. Show a natural Arabic label in the
// cart and at checkout when the language is Arabic.
export function localizedOptionLabel(option: string): string {
  if (i18n.language !== 'ar') return option;
  return AR_OPTION_LABELS[option] || option;
}

export function arabicProductDescription(
  product: { category?: string } | null | undefined,
  fallback?: string | null
): string {
  const text = String(fallback || '').trim();
  if (/[\u0600-\u06FF]/.test(text)) return text;
  const category = product?.category ? String(product.category) : '';
  return AR_PRODUCT_DESCRIPTION[category] || 'تشكيلة مختارة من بوتيك زول.';
}

