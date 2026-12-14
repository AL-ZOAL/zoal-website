// Shared, customer-friendly formatting for the account area.
// Nothing here changes data: it only makes dates, statuses and phones easy to read.

const AR_STATUS: Record<string, string> = {
  Pending: 'قيد المراجعة',
  Confirmed: 'تم التأكيد',
  Processing: 'قيد التجهيز',
  Preparing: 'قيد التجهيز',
  Packed: 'تم التغليف',
  'Ready for Shipping': 'جاهز للشحن',
  Shipped: 'تم الشحن',
  'Out for Delivery': 'في الطريق إليك',
  Delivered: 'تم التوصيل',
  Completed: 'مكتمل',
  Cancelled: 'ملغي',
  Returned: 'مرتجع',
  'Refund Requested': 'طلب استرداد',
  'Refund Approved': 'تمت الموافقة على الاسترداد',
  'Refund Completed': 'تم استرداد المبلغ',
};

const EN_STATUS: Record<string, string> = {
  Pending: 'Awaiting confirmation',
  Confirmed: 'Confirmed',
  Processing: 'Being prepared',
  Preparing: 'Being prepared',
  Packed: 'Packed',
  'Ready for Shipping': 'Ready to ship',
  Shipped: 'Shipped',
  'Out for Delivery': 'Out for delivery',
  Delivered: 'Delivered',
  Completed: 'Completed',
  Cancelled: 'Cancelled',
  Returned: 'Returned',
  'Refund Requested': 'Refund requested',
  'Refund Approved': 'Refund approved',
  'Refund Completed': 'Refund completed',
};

const AR_PAYMENT: Record<string, string> = {
  Paid: 'مدفوع',
  Unpaid: 'بانتظار الدفع',
  Pending: 'بانتظار الدفع',
  Failed: 'لم يكتمل الدفع',
  Refunded: 'مسترد',
  'Partially Refunded': 'مسترد جزئياً',
};

const EN_PAYMENT: Record<string, string> = {
  Paid: 'Paid',
  Unpaid: 'Payment due',
  Pending: 'Payment due',
  Failed: 'Payment not completed',
  Refunded: 'Refunded',
  'Partially Refunded': 'Partly refunded',
};

const AR_CITY: Record<string, string> = {
  Dammam: 'الدمام',
  'Al Hofuf': 'الهفوف',
  Riyadh: 'الرياض',
  Jeddah: 'جدة',
  Khobar: 'الخبر',
  Dhahran: 'الظهران',
};

const AR_ADDRESS_LABEL: Record<string, string> = {
  Home: 'المنزل',
  Work: 'العمل',
  Other: 'أخرى',
};

/** Title-cases a raw key such as ready_for_shipping when no friendly label exists. */
function fromRawCode(value: string): string {
  return value
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/^[a-z]/, (c) => c.toUpperCase());
}

export function customerStatusLabel(status?: string | null, isAr = false): string {
  const key = String(status || '').trim();
  if (!key) return isAr ? 'قيد المراجعة' : 'Awaiting confirmation';
  const map = isAr ? AR_STATUS : EN_STATUS;
  return map[key] || fromRawCode(key);
}

export function paymentStatusLabel(status?: string | null, isAr = false): string {
  const key = String(status || '').trim();
  if (!key) return isAr ? 'بانتظار الدفع' : 'Payment due';
  const map = isAr ? AR_PAYMENT : EN_PAYMENT;
  return map[key] || fromRawCode(key);
}

export function addressLabel(label?: string | null, isAr = false): string {
  const key = String(label || '').trim();
  if (!key) return isAr ? 'أخرى' : 'Other';
  return isAr ? AR_ADDRESS_LABEL[key] || key : key;
}

export function cityLabel(city?: string | null, isAr = false): string {
  const key = String(city || '').trim();
  if (!key) return isAr ? 'الدمام' : 'Dammam';
  return isAr ? AR_CITY[key] || key : key;
}

/** Shows Gregorian dates with Latin digits in both languages, e.g. 13 Dec 2026. */
export function formatAccountDate(value?: string | Date | null, isAr = false): string {
  if (!value) return isAr ? 'غير متوفر' : 'Not available';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    // Some records already hold a short text date; show it as-is.
    const text = String(value).trim();
    return text || (isAr ? 'غير متوفر' : 'Not available');
  }
  return new Intl.DateTimeFormat(isAr ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/** Short phone display that keeps digits readable in both directions. */
export function formatPhone(value?: string | null): string {
  const text = String(value || '').trim();
  if (!text) return '';
  return text.replace(/[^\d+\s-]/g, '').replace(/\s+/g, ' ');
}
