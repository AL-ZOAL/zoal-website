export interface BilingualCopy {
  en: string;
  ar: string;
}

export type StoreCategoryId = 'coffee' | 'bakery' | 'market' | 'fashion' | 'thobes';

export interface CategoryCopy {
  label: BilingualCopy;
  title: BilingualCopy;
  description: BilingualCopy;
  intro: BilingualCopy;
  deliveryNote: BilingualCopy;
  keywords: BilingualCopy;
}

export const STORE_CATEGORY_IDS: StoreCategoryId[] = ['coffee', 'bakery', 'market', 'fashion', 'thobes'];

/**
 * Public category copy shared by the storefront, SEO head and server-rendered
 * metadata. It only names products that exist in the repository catalog.
 */
export const CATEGORY_CONTENT: Record<StoreCategoryId, CategoryCopy> = {
  coffee: {
    label: { en: 'Coffee House', ar: 'بيت القهوة' },
    title: {
      en: 'Specialty Coffee in Al Hofuf | ZOAL Coffee House',
      ar: 'قهوة مختصة في الهفوف | بيت القهوة زول'
    },
    description: {
      en: 'Specialty Arabica drinks in Al Hofuf: Royal Saffron Gold Latte, Obsidian Velvet Cold Brew and Taif Rose Saffron Tea at the ZOAL flagship lounge.',
      ar: 'مشروبات أرابيكا مختصة في الهفوف: لاتيه الزعفران الملكي، والقهوة الباردة أوبسيديان، وشاي الورد الطائفي بالزعفران في صالة زول الرئيسية.'
    },
    intro: {
      en: 'Our coffee house serves three signature drinks at the Al Hofuf flagship lounge. Coffee items use local-only delivery, so choose pickup at the lounge or local delivery inside the Al Hofuf zone.',
      ar: 'يقدّم بيت القهوة ثلاثة مشروبات مميزة في صالة زول الرئيسية بالهفوف. منتجات القهوة مخصّصة للتوصيل المحلي فقط، لذا اختر الاستلام من الصالة أو التوصيل المحلي داخل نطاق الهفوف.'
    },
    deliveryNote: {
      en: 'Pickup in Al Hofuf or local delivery inside the Al Hofuf zone. Not eligible for delivery to Al Ahsa or Dammam.',
      ar: 'الاستلام من الهفوف أو التوصيل المحلي داخل نطاق الهفوف. غير متاح للتوصيل إلى الأحساء أو الدمام.'
    },
    keywords: {
      en: 'specialty coffee Al Hofuf, coffee shop Al Hofuf, saffron latte, cold brew, ZOAL',
      ar: 'قهوة مختصة, قهوة الهفوف, مقهى الهفوف, لاتيه الزعفران, زول'
    }
  },
  bakery: {
    label: { en: 'Bakery & Snacks', ar: 'المخبوزات والوجبات الخفيفة' },
    title: {
      en: 'Sudanese Bakery & Snacks in Al Hofuf | ZOAL',
      ar: 'مخبوزات ووجبات خفيفة سودانية في الهفوف | زول'
    },
    description: {
      en: 'Fresh Sudanese bakery in Al Hofuf: traditional Hoboz bread, saffron Ghoriba biscuits and spiced Sambuxas baked at the ZOAL flagship lounge.',
      ar: 'مخبوزات سودانية طازجة في الهفوف: خبز الهبوز التقليدي، وغريبة الزعفران، والسمبوكس المحمّص من صالة زول الرئيسية.'
    },
    intro: {
      en: 'The bakery counter offers Hoboz bread, Ghoriba biscuits and Sambuxas at the Al Hofuf flagship lounge. Bakery items are local-only: pick them up at the lounge or request local delivery inside the Al Hofuf zone.',
      ar: 'يقدّم قسم المخبوزات خبز الهبوز، والغريبة، والسمبوكس في صالة زول الرئيسية بالهفوف. منتجات المخبوزات محلية فقط: استلمها من الصالة أو اطلب التوصيل المحلي داخل نطاق الهفوف.'
    },
    deliveryNote: {
      en: 'Pickup in Al Hofuf or local delivery inside the Al Hofuf zone. Not eligible for delivery to Al Ahsa or Dammam.',
      ar: 'الاستلام من الهفوف أو التوصيل المحلي داخل نطاق الهفوف. غير متاح للتوصيل إلى الأحساء أو الدمام.'
    },
    keywords: {
      en: 'Sudanese bakery Al Hofuf, bakery Al Hofuf, Hoboz bread, Ghoriba, Sambuxa, ZOAL',
      ar: 'مخبوزات سودانية, مخبز الهفوف, خبز الهبوز, غريبة الزعفران, سمبوكس, زول'
    }
  },
  market: {
    label: { en: 'Grocery & Market', ar: 'البقالة والسوق' },
    title: {
      en: 'Grocery & Sudanese Market in Al Hofuf | ZOAL',
      ar: 'بقالة وسوق سوداني في الهفوف | زول'
    },
    description: {
      en: 'Shop Sudanese market essentials in Al Hofuf: Kordofan Karkadeh hibiscus and raw Hashab gum Arabic from the ZOAL flagship lounge.',
      ar: 'تسوق من زول الكركديه من كردفان والصمغ العربي الخام ومنتجات السوق السوداني من صالة زول الرئيسية في الهفوف.'
    },
    intro: {
      en: 'The market selection includes Kordofan Karkadeh hibiscus and raw Hashab gum Arabic. Both items are marked nationwide shipping in the catalog, and you can also buy them at the Al Hofuf flagship lounge.',
      ar: 'تشمل تشكيلة السوق الكركديه من كردفان والصمغ العربي الخام. المنتجان مسجّلان للشحن الوطني في الكتالوج، ويمكنك أيضاً شراؤهما من صالة زول الرئيسية في الهفوف.'
    },
    deliveryNote: {
      en: 'Available for pickup in Al Hofuf. Catalog items are marked nationwide; checkout shows the delivery option for your address.',
      ar: 'متاح للاستلام من الهفوف. المنتجات مسجلة للشحن الوطني، وتظهر خيارات التوصيل لعنوانك عند إتمام الطلب.'
    },
    keywords: {
      en: 'grocery store Al Hofuf, Sudanese products Al Hofuf, Karkadeh, gum Arabic, ZOAL',
      ar: 'سوق سوداني, بقالة الهفوف, كركديه, صمغ عربي, منتجات سودانية, زول'
    }
  },
  fashion: {
    label: { en: 'Abayas & Fashion', ar: 'العبايات والأزياء' },
    title: {
      en: 'Abayas & Sudanese Fashion in Al Hofuf | ZOAL',
      ar: 'عبايات وأزياء سودانية في الهفوف | زول'
    },
    description: {
      en: 'Discover women’s fashion in Al Hofuf: imported Sudanese Toob dresses and a silk abaya with gold embroidery from the ZOAL flagship lounge.',
      ar: 'اكتشف أزياء زول النسائية في الهفوف: الثوب السوداني المستورد والعباية الحريرية المطرزة بخيوط الذهب من صالة زول الرئيسية.'
    },
    intro: {
      en: 'The fashion collection includes the imported Sudanese Toob and the Royal Silk Abaya. Both are marked nationwide shipping in the catalog and are available at the Al Hofuf flagship lounge.',
      ar: 'تشمل تشكيلة الأزياء الثوب السوداني المستورد والعباية الحريرية الملكية. المنتجان مسجّلان للشحن الوطني في الكتالوج ومتوفران في صالة زول الرئيسية بالهفوف.'
    },
    deliveryNote: {
      en: 'Available for pickup in Al Hofuf. Catalog items are marked nationwide; checkout shows the delivery option for your address.',
      ar: 'متاح للاستلام من الهفوف. المنتجات مسجلة للشحن الوطني، وتظهر خيارات التوصيل لعنوانك عند إتمام الطلب.'
    },
    keywords: {
      en: 'abayas Al Hofuf, Sudanese Toob, women fashion Al Hofuf, silk abaya, ZOAL',
      ar: 'عبايات الهفوف, أزياء سودانية, ثوب سوداني, أزياء نسائية, زول'
    }
  },
  thobes: {
    label: { en: "Thobes & Men's Wear", ar: 'الثياب والملابس الرجالية' },
    title: {
      en: "Sudanese Thobes & Men's Wear in Al Hofuf | ZOAL",
      ar: 'ثياب سودانية وملابس رجالية في الهفوف | زول'
    },
    description: {
      en: 'Shop Sudanese thobes in Al Hofuf: the Luxury Sudanese White Thobe and the Modern Heritage Men’s Thobe at the ZOAL flagship lounge.',
      ar: 'تسوق الثياب السودانية في الهفوف: الثوب السوداني الأبيض الفاخر وثوب التراث العصري للرجال من صالة زول الرئيسية.'
    },
    intro: {
      en: 'Our thobes collection includes the Luxury Sudanese White Thobe and the Modern Heritage Men’s Thobe. Both are marked nationwide shipping in the catalog and are available at the Al Hofuf flagship lounge.',
      ar: 'تشمل تشكيلة الثياب الثوب السوداني الأبيض الفاخر وثوب التراث العصري للرجال. المنتجان مسجّلان للشحن الوطني في الكتالوج ومتوفران في صالة زول الرئيسية بالهفوف.'
    },
    deliveryNote: {
      en: 'Available for pickup in Al Hofuf. Catalog items are marked nationwide; checkout shows the delivery option for your address.',
      ar: 'متاح للاستلام من الهفوف. المنتجات مسجلة للشحن الوطني، وتظهر خيارات التوصيل لعنوانك عند إتمام الطلب.'
    },
    keywords: {
      en: 'Sudanese thobes Al Hofuf, men traditional wear Al Hofuf, white thobe, ZOAL',
      ar: 'ثياب سودانية, ثوب الهفوف, ملابس رجالية, زول'
    }
  }
};
