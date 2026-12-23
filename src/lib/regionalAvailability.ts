import { CATEGORY_CONTENT, type BilingualCopy, type StoreCategoryId } from './categoryContent';

export type RegionId = 'al-hofuf' | 'al-ahsa' | 'dammam';
export type RegionPageKey = 'location-hofuf' | 'delivery-ahsa' | 'delivery-dammam';
export type RegionDeliveryStatus = 'confirmed' | 'checkout' | 'pending' | 'not_eligible';

export interface RegionAvailabilityRow {
  status: RegionDeliveryStatus;
  note: BilingualCopy;
}

export interface RegionalPage {
  id: RegionId;
  pageKey: RegionPageKey;
  path: string;
  type: 'store' | 'delivery';
  cityName: BilingualCopy;
  label: BilingualCopy;
  breadcrumb: BilingualCopy;
  title: BilingualCopy;
  description: BilingualCopy;
  keywords: BilingualCopy;
  h1: BilingualCopy;
  lede: BilingualCopy;
  hasPhysicalStore: boolean;
  statusTitle: BilingualCopy;
  statusBody: BilingualCopy;
  pickupSummary: BilingualCopy;
  paragraphs: BilingualCopy[];
  orderingSteps: BilingualCopy[];
  availability: Record<StoreCategoryId, RegionAvailabilityRow>;
}

export const DELIVERY_STATUS_LABELS: Record<RegionDeliveryStatus, BilingualCopy> = {
  confirmed: {
    en: 'Local delivery in Al Hofuf zone',
    ar: 'توصيل محلي داخل نطاق الهفوف'
  },
  checkout: {
    en: 'Nationwide shipping item',
    ar: 'منتج مؤهل للشحن الوطني'
  },
  pending: {
    en: 'Carrier confirmation pending',
    ar: 'بانتظار تأكيد الناقل'
  },
  not_eligible: {
    en: 'Not available outside Al Hofuf',
    ar: 'غير متاح خارج الهفوف'
  }
};

const LOCAL_ONLY_NOTE = (cityEn: string, cityAr: string): BilingualCopy => ({
  en: `Local-only in Al Hofuf. This category is not eligible for delivery to ${cityEn}.`,
  ar: `مخصّص للهفوف فقط. هذا القسم غير متاح للتوصيل إلى ${cityAr}.`
});

export const REGIONAL_PAGES: Record<RegionId, RegionalPage> = {
  'al-hofuf': {
    id: 'al-hofuf',
    pageKey: 'location-hofuf',
    path: '/locations/al-hofuf',
    type: 'store',
    cityName: { en: 'Al Hofuf', ar: 'الهفوف' },
    label: { en: 'Al Hofuf Store', ar: 'متجر الهفوف' },
    breadcrumb: { en: 'Al Hofuf Store', ar: 'متجر الهفوف' },
    title: {
      en: 'ZOAL Al Hofuf Store & Pickup | Coffee, Bakery, Fashion & Thobes',
      ar: 'متجر زول واستلام الطلبات في الهفوف | قهوة ومخبوزات وأزياء وثياب'
    },
    description: {
      en: 'Visit the ZOAL flagship lounge in Al Hofuf for pickup, local coffee and bakery delivery, and checkout options for market, fashion and thobes.',
      ar: 'زر صالة زول الرئيسية في الهفوف للاستلام والتوصيل المحلي للقهوة والمخبوزات، وخيارات الشحن للسوق والأزياء والثياب عند الدفع.'
    },
    keywords: {
      en: 'ZOAL Al Hofuf, ZOAL store, pickup Al Hofuf, coffee Al Hofuf, bakery Al Hofuf, thobes Al Hofuf',
      ar: 'متجر زول الهفوف, استلام الطلبات الهفوف, قهوة الهفوف, مخبوزات الهفوف, ثياب الهفوف'
    },
    h1: {
      en: 'ZOAL in Al Hofuf: Store, Pickup and Local Delivery',
      ar: 'زول في الهفوف: المتجر والاستلام والتوصيل المحلي'
    },
    lede: {
      en: 'The ZOAL Al Hofuf Flagship Lounge is our only physical store. Pickup is available for every category. Coffee and bakery use local delivery inside the Al Hofuf zone; market, fashion and thobes are marked nationwide shipping items.',
      ar: 'صالة زول الرئيسية في الهفوف هي متجرنا الفعلي الوحيد. الاستلام متاح لجميع الأقسام. القهوة والمخبوزات تستخدمان التوصيل المحلي داخل نطاق الهفوف، بينما السوق والأزياء والثياب مسجلة كمنتجات للشحن الوطني.'
    },
    hasPhysicalStore: true,
    statusTitle: {
      en: 'Verified physical store in Al Hofuf',
      ar: 'متجر فعلي موثّق في الهفوف'
    },
    statusBody: {
      en: 'Address, hours and category rules below come from the store profile and catalog in this repository.',
      ar: 'العنوان وأوقات العمل وقواعد الأقسام أدناه مأخوذة من ملف المتجر والكتالوج في هذا المستودع.'
    },
    pickupSummary: {
      en: 'Pickup is available at the flagship lounge for every category.',
      ar: 'الاستلام متاح من الصالة الرئيسية لجميع الأقسام.'
    },
    paragraphs: [
      {
        en: 'The flagship lounge is at Abu Bakr As Siddiq Rd, Almuallimeen, Al Hofuf 36361, Saudi Arabia. It is open daily from 08:00 to 00:00.',
        ar: 'تقع الصالة الرئيسية في طريق أبو بكر الصديق، المعلمين، الهفوف 36361، المملكة العربية السعودية. وهي مفتوحة يومياً من 08:00 صباحاً حتى 12:00 منتصف الليل.'
      },
      {
        en: 'Coffee and bakery items use LOCAL_ONLY delivery. Checkout accepts local delivery only inside the Al Hofuf local zone, so these items are not sent to Al Ahsa or Dammam.',
        ar: 'منتجات القهوة والمخبوزات مخصّصة للتوصيل المحلي فقط. يقبل إتمام الطلب التوصيل المحلي داخل نطاق الهفوف فقط، لذا لا تُرسل هذه المنتجات إلى الأحساء أو الدمام.'
      },
      {
        en: 'Market, fashion and thobes are marked NATIONWIDE. Checkout shows the delivery option that matches your address. If no option appears, contact support before you place the order.',
        ar: 'السوق والأزياء والثياب مسجلة للشحن الوطني. يعرض إتمام الطلب خيار التوصيل المناسب لعنوانك. إذا لم يظهر أي خيار، فتواصل مع الدعم قبل إرسال الطلب.'
      }
    ],
    orderingSteps: [
      {
        en: 'Choose a category from the verified list below.',
        ar: 'اختر قسماً من القائمة الموثّقة أدناه.'
      },
      {
        en: 'Pick up at the Al Hofuf flagship lounge, or check the delivery option shown for your address at checkout.',
        ar: 'استلم من صالة زول الرئيسية في الهفوف، أو تحقق من خيار التوصيل الظاهر لعنوانك عند إتمام الطلب.'
      },
      {
        en: 'Contact support if checkout does not show a delivery option for your cart.',
        ar: 'تواصل مع الدعم إذا لم يعرض إتمام الطلب خيار توصيل لسلتك.'
      }
    ],
    availability: {
      coffee: {
        status: 'confirmed',
        note: {
          en: 'Choose pickup at the lounge or local delivery inside the Al Hofuf local zone.',
          ar: 'اختر الاستلام من الصالة أو التوصيل المحلي داخل نطاق الهفوف.'
        }
      },
      bakery: {
        status: 'confirmed',
        note: {
          en: 'Choose pickup at the lounge or local delivery inside the Al Hofuf local zone.',
          ar: 'اختر الاستلام من الصالة أو التوصيل المحلي داخل نطاق الهفوف.'
        }
      },
      market: {
        status: 'checkout',
        note: {
          en: 'Sold at the flagship lounge and marked nationwide shipping in the catalog. Delivery options appear at checkout.',
          ar: 'متاح في الصالة الرئيسية ومسجّل للشحن الوطني في الكتالوج. تظهر خيارات التوصيل عند إتمام الطلب.'
        }
      },
      fashion: {
        status: 'checkout',
        note: {
          en: 'Sold at the flagship lounge and marked nationwide shipping in the catalog. Delivery options appear at checkout.',
          ar: 'متاح في الصالة الرئيسية ومسجّل للشحن الوطني في الكتالوج. تظهر خيارات التوصيل عند إتمام الطلب.'
        }
      },
      thobes: {
        status: 'checkout',
        note: {
          en: 'Sold at the flagship lounge and marked nationwide shipping in the catalog. Delivery options appear at checkout.',
          ar: 'متاح في الصالة الرئيسية ومسجّل للشحن الوطني في الكتالوج. تظهر خيارات التوصيل عند إتمام الطلب.'
        }
      }
    }
  },
  'al-ahsa': {
    id: 'al-ahsa',
    pageKey: 'delivery-ahsa',
    path: '/delivery/al-ahsa',
    type: 'delivery',
    cityName: { en: 'Al Ahsa', ar: 'الأحساء' },
    label: { en: 'Al Ahsa Delivery', ar: 'التوصيل إلى الأحساء' },
    breadcrumb: { en: 'Delivery to Al Ahsa', ar: 'التوصيل إلى الأحساء' },
    title: {
      en: 'ZOAL Delivery to Al Ahsa | Availability and Order Guide',
      ar: 'توصيل زول إلى الأحساء | التوفر ودليل الطلب'
    },
    description: {
      en: 'ZOAL has no branch in Al Ahsa. Check coffee, bakery, market, fashion and thobes delivery status before ordering and contact support to confirm a carrier.',
      ar: 'لا يوجد فرع لزول في الأحساء. تعرّف على حالة توصيل القهوة والمخبوزات والسوق والأزياء والثياب قبل الطلب، وتواصل مع الدعم لتأكيد الناقل.'
    },
    keywords: {
      en: 'ZOAL delivery Al Ahsa, Sudanese products Al Ahsa, thobes Al Ahsa, coffee Al Ahsa delivery',
      ar: 'توصيل زول الأحساء, منتجات سودانية الأحساء, ثياب الأحساء, قهوة الأحساء'
    },
    h1: {
      en: 'Delivery to Al Ahsa: Current Availability',
      ar: 'التوصيل إلى الأحساء: التوفر الحالي'
    },
    lede: {
      en: 'Al Ahsa is part of our regional delivery planning, but we do not have a confirmed delivery service for every category yet. ZOAL has no physical branch in Al Ahsa.',
      ar: 'الأحساء ضمن تخطيط التوصيل الإقليمي لدينا، لكننا لا نملك خدمة توصيل مؤكدة لكل قسم حتى الآن. لا يوجد فرع فعلي لزول في الأحساء.'
    },
    hasPhysicalStore: false,
    statusTitle: {
      en: 'No physical branch in Al Ahsa',
      ar: 'لا يوجد فرع فعلي في الأحساء'
    },
    statusBody: {
      en: 'None of the five categories has a confirmed Al Ahsa delivery option in the current checkout rules. Contact support before placing a delivery order.',
      ar: 'لا يوجد أي قسم من الأقسام الخمسة لديه خيار توصيل مؤكد إلى الأحساء في قواعد إتمام الطلب الحالية. تواصل مع الدعم قبل إرسال طلب التوصيل.'
    },
    pickupSummary: {
      en: 'Pickup is not available in Al Ahsa. Pickup is only at the Al Hofuf flagship lounge.',
      ar: 'الاستلام غير متاح في الأحساء. الاستلام متاح فقط من صالة زول الرئيسية في الهفوف.'
    },
    paragraphs: [
      {
        en: 'ZOAL does not have a physical branch in Al Ahsa. The only pickup location is the Al Hofuf flagship lounge at Abu Bakr As Siddiq Rd, Almuallimeen, Al Hofuf 36361.',
        ar: 'لا يوجد فرع فعلي لزول في الأحساء. موقع الاستلام الوحيد هو صالة زول الرئيسية في طريق أبو بكر الصديق، المعلمين، الهفوف 36361.'
      },
      {
        en: 'Coffee and bakery are local-only. They cannot be delivered to Al Ahsa, and the checkout local zone does not include Al Ahsa.',
        ar: 'القهوة والمخبوزات مخصّصة للهفوف فقط. لا يمكن توصيلها إلى الأحساء، ونطاق التوصيل المحلي في إتمام الطلب لا يشمل الأحساء.'
      },
      {
        en: 'Market, fashion and thobes are marked nationwide in the catalog, but Al Ahsa has no confirmed carrier rule in checkout. Contact support to confirm delivery before placing an order.',
        ar: 'السوق والأزياء والثياب مسجلة للشحن الوطني في الكتالوج، لكن لا توجد قاعدة ناقل مؤكدة للأحساء في إتمام الطلب. تواصل مع الدعم لتأكيد التوصيل قبل إرسال الطلب.'
      }
    ],
    orderingSteps: [
      {
        en: 'Check the category status in the table above. Coffee and bakery are not deliverable to Al Ahsa.',
        ar: 'راجع حالة القسم في الجدول أعلاه. القهوة والمخبوزات غير متاحة للتوصيل إلى الأحساء.'
      },
      {
        en: 'For market, fashion or thobes, contact support on WhatsApp or phone to confirm whether a carrier is available.',
        ar: 'بالنسبة للسوق أو الأزياء أو الثياب، تواصل مع الدعم عبر واتساب أو الهاتف لتأكيد توفر الناقل.'
      },
      {
        en: 'Place a delivery order only after support confirms the carrier, price and delivery window.',
        ar: 'أرسل طلب التوصيل فقط بعد أن يؤكد الدعم الناقل والسعر وموعد التوصيل.'
      }
    ],
    availability: {
      coffee: { status: 'not_eligible', note: LOCAL_ONLY_NOTE('Al Ahsa', 'الأحساء') },
      bakery: { status: 'not_eligible', note: LOCAL_ONLY_NOTE('Al Ahsa', 'الأحساء') },
      market: {
        status: 'pending',
        note: {
          en: 'Marked nationwide in the catalog. Al Ahsa delivery needs carrier confirmation before you order.',
          ar: 'مسجّل للشحن الوطني في الكتالوج. توصيل الأحساء يحتاج تأكيد الناقل قبل الطلب.'
        }
      },
      fashion: {
        status: 'pending',
        note: {
          en: 'Marked nationwide in the catalog. Al Ahsa delivery needs carrier confirmation before you order.',
          ar: 'مسجّل للشحن الوطني في الكتالوج. توصيل الأحساء يحتاج تأكيد الناقل قبل الطلب.'
        }
      },
      thobes: {
        status: 'pending',
        note: {
          en: 'Marked nationwide in the catalog. Al Ahsa delivery needs carrier confirmation before you order.',
          ar: 'مسجّل للشحن الوطني في الكتالوج. توصيل الأحساء يحتاج تأكيد الناقل قبل الطلب.'
        }
      }
    }
  },
  'dammam': {
    id: 'dammam',
    pageKey: 'delivery-dammam',
    path: '/delivery/dammam',
    type: 'delivery',
    cityName: { en: 'Dammam', ar: 'الدمام' },
    label: { en: 'Dammam Delivery', ar: 'التوصيل إلى الدمام' },
    breadcrumb: { en: 'Delivery to Dammam', ar: 'التوصيل إلى الدمام' },
    title: {
      en: 'ZOAL Delivery to Dammam | Thobes, Fashion and Availability',
      ar: 'توصيل زول إلى الدمام | الثياب والأزياء والتوفر'
    },
    description: {
      en: 'ZOAL has no branch in Dammam. Fashion and thobes are marked nationwide, but delivery needs carrier confirmation. Coffee and bakery are local to Al Hofuf.',
      ar: 'لا يوجد فرع لزول في الدمام. الأزياء والثياب مسجلة للشحن الوطني، لكن التوصيل يحتاج تأكيد الناقل. القهوة والمخبوزات محلية في الهفوف فقط.'
    },
    keywords: {
      en: 'ZOAL delivery Dammam, thobes Dammam, Sudanese thobes Dammam, abaya Dammam delivery',
      ar: 'توصيل زول الدمام, ثياب سودانية الدمام, ثوب الدمام, عبايات الدمام'
    },
    h1: {
      en: 'Delivery to Dammam: Thobes, Fashion and Availability',
      ar: 'التوصيل إلى الدمام: الثياب والأزياء والتوفر'
    },
    lede: {
      en: 'We do not have a physical ZOAL branch in Dammam. Fashion and thobes are reported as delivery categories, but we have not confirmed a Dammam carrier in checkout yet.',
      ar: 'لا يوجد فرع فعلي لزول في الدمام. الأزياء والثياب مسجلة كأقسام للتوصيل، لكننا لم نؤكد ناقلاً للدمام في إتمام الطلب بعد.'
    },
    hasPhysicalStore: false,
    statusTitle: {
      en: 'No physical branch in Dammam',
      ar: 'لا يوجد فرع فعلي في الدمام'
    },
    statusBody: {
      en: 'Dammam is a regional delivery target, not a confirmed delivery service. No category shows a confirmed Dammam delivery option in the current checkout rules.',
      ar: 'الدمام هدف للتوصيل الإقليمي وليست خدمة توصيل مؤكدة. لا يعرض أي قسم خيار توصيل مؤكداً إلى الدمام في قواعد إتمام الطلب الحالية.'
    },
    pickupSummary: {
      en: 'Pickup is not available in Dammam. Pickup is only at the Al Hofuf flagship lounge.',
      ar: 'الاستلام غير متاح في الدمام. الاستلام متاح فقط من صالة زول الرئيسية في الهفوف.'
    },
    paragraphs: [
      {
        en: 'ZOAL does not have a physical branch in Dammam. The only pickup location is the Al Hofuf flagship lounge at Abu Bakr As Siddiq Rd, Almuallimeen, Al Hofuf 36361.',
        ar: 'لا يوجد فرع فعلي لزول في الدمام. موقع الاستلام الوحيد هو صالة زول الرئيسية في طريق أبو بكر الصديق، المعلمين، الهفوف 36361.'
      },
      {
        en: 'Fashion, including the imported Sudanese Toob and silk abaya, and the thobes collection are marked NATIONWIDE in our catalog. Dammam delivery is still pending carrier confirmation, so we do not promise a delivery date.',
        ar: 'الأزياء، بما فيها الثوب السوداني المستورد والعباية الحريرية، وتشكيلة الثياب مسجلة للشحن الوطني في الكتالوج. توصيل الدمام لا يزال بانتظار تأكيد الناقل، لذا لا نَعِد بموعد توصيل.'
      },
      {
        en: 'Coffee and bakery are local-only in Al Hofuf. Market and grocery items are not advertised for Dammam delivery until operations confirm coverage.',
        ar: 'القهوة والمخبوزات محلية في الهفوف فقط. منتجات السوق والبقالة لا يُعلن عنها للتوصيل إلى الدمام حتى تؤكد العمليات التغطية.'
      }
    ],
    orderingSteps: [
      {
        en: 'Check the category status in the table above. Coffee and bakery are not deliverable to Dammam.',
        ar: 'راجع حالة القسم في الجدول أعلاه. القهوة والمخبوزات غير متاحة للتوصيل إلى الدمام.'
      },
      {
        en: 'For fashion or thobes, contact support on WhatsApp or phone to confirm whether a Dammam carrier is available.',
        ar: 'بالنسبة للأزياء أو الثياب، تواصل مع الدعم عبر واتساب أو الهاتف لتأكيد توفر ناقل إلى الدمام.'
      },
      {
        en: 'Place a delivery order only after support confirms the carrier, price and delivery window.',
        ar: 'أرسل طلب التوصيل فقط بعد أن يؤكد الدعم الناقل والسعر وموعد التوصيل.'
      }
    ],
    availability: {
      coffee: { status: 'not_eligible', note: LOCAL_ONLY_NOTE('Dammam', 'الدمام') },
      bakery: { status: 'not_eligible', note: LOCAL_ONLY_NOTE('Dammam', 'الدمام') },
      market: {
        status: 'pending',
        note: {
          en: 'Not advertised for Dammam delivery until operations confirm coverage.',
          ar: 'غير معلن عنه للتوصيل إلى الدمام حتى تؤكد العمليات التغطية.'
        }
      },
      fashion: {
        status: 'pending',
        note: {
          en: 'Marked nationwide in the catalog. Dammam delivery needs carrier confirmation before you order.',
          ar: 'مسجّل للشحن الوطني في الكتالوج. توصيل الدمام يحتاج تأكيد الناقل قبل الطلب.'
        }
      },
      thobes: {
        status: 'pending',
        note: {
          en: 'Marked nationwide in the catalog. Dammam delivery needs carrier confirmation before you order.',
          ar: 'مسجّل للشحن الوطني في الكتالوج. توصيل الدمام يحتاج تأكيد الناقل قبل الطلب.'
        }
      }
    }
  }
};

export const REGION_PAGE_KEYS: RegionPageKey[] = ['location-hofuf', 'delivery-ahsa', 'delivery-dammam'];

export const REGION_PAGE_KEY_TO_ID: Record<RegionPageKey, RegionId> = {
  'location-hofuf': 'al-hofuf',
  'delivery-ahsa': 'al-ahsa',
  'delivery-dammam': 'dammam'
};

export function isRegionPageKey(value: string): value is RegionPageKey {
  return (REGION_PAGE_KEYS as string[]).includes(value);
}

export function getRegionPage(pageKey: string): RegionalPage | null {
  if (!isRegionPageKey(pageKey)) return null;
  return REGIONAL_PAGES[REGION_PAGE_KEY_TO_ID[pageKey]];
}

export function getRegionPageByPath(normalizedPath: string): RegionalPage | null {
  return Object.values(REGIONAL_PAGES).find((page) => page.path === normalizedPath) || null;
}

export function getCategoryLabel(category: StoreCategoryId, lang: 'en' | 'ar'): string {
  return CATEGORY_CONTENT[category].label[lang];
}

export interface RegionCartEvaluation {
  status: RegionDeliveryStatus;
  blocked: StoreCategoryId[];
  pending: StoreCategoryId[];
  eligibleForCheckout: StoreCategoryId[];
}

/**
 * Summarizes the public availability table for a cart. This is a content and
 * policy check only; it does not replace the checkout shipping resolver.
 */
export function evaluateCartForRegion(region: RegionId, categories: StoreCategoryId[]): RegionCartEvaluation {
  const unique = [...new Set(categories)];
  const page = REGIONAL_PAGES[region];
  const blocked = unique.filter((category) => page.availability[category].status === 'not_eligible');
  const pending = unique.filter((category) => page.availability[category].status === 'pending');
  const eligibleForCheckout = unique.filter((category) => {
    const status = page.availability[category].status;
    return status === 'confirmed' || status === 'checkout';
  });
  const status: RegionDeliveryStatus = blocked.length > 0
    ? 'not_eligible'
    : pending.length > 0
      ? 'pending'
      : 'confirmed';
  return { status, blocked, pending, eligibleForCheckout };
}
