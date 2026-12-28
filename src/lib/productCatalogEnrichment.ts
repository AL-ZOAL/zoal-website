/**
 * Bilingual catalog copy for the reviewed ZOAL product import groups (P001-P109).
 *
 * Rules:
 * - Customer-facing copy never keeps internal QA notes such as "(brand unverified)".
 * - Brand, material, origin and size claims use only facts visible in the source
 *   titles/labels. Everything else stays neutral and says what is not confirmed.
 * - Prices are never created or changed here. Items with no price are flagged only.
 */

export type EnrichmentKind =
  | 'footwear'
  | 'beauty'
  | 'soap'
  | 'fragrance'
  | 'watch'
  | 'shirt'
  | 'scarf'
  | 'food'
  | 'general';

export interface CatalogEnrichmentRecord {
  en: string;
  ar: string;
  kind?: EnrichmentKind;
  descEn?: string;
  descAr?: string;
  shortEn?: string;
  shortAr?: string;
  titleEn?: string;
  titleAr?: string;
}

export interface CatalogCopy {
  groupId?: string;
  nameEn: string;
  nameAr: string;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
  shortDescriptionEn: string;
  shortDescriptionAr: string;
}

const SAMPLE_COPY: Record<string, CatalogEnrichmentRecord> = {
  P001: {
    en: "Al-Nuaim Sandaliyah Nua'im Attar Roll-On 6 ml",
    ar: "العنيم عطر صندلية نعيم رول أون ٦ مل",
    kind: 'fragrance',
    titleEn: "Al-Nuaim Sandaliyah Nua'im Attar 6 ml",
    titleAr: "العنيم عطر صندلية نعيم رول أون ٦ مل",
    shortEn: "6 ml roll-on attar from Al-Nuaim, labelled Sandaliyah Nua'im.",
    shortAr: "عطر رول أون ٦ مل من العنيم بخط صندلية نعيم.",
    descEn: "Roll-on attar from Al-Nuaim in the Sandaliyah Nua'im line. The 6 ml box also shows the name Sandaliyah Al Hamama and the packer name M/s. Sheikh Attar Ahmad. Full ingredients, country of origin and expiry date are not confirmed from the photos.",
    descAr: "عطر رول أون من العنيم بخط صندلية نعيم. تظهر على العبوة أيضًا عبارة صندلية الحمامة وبيانات ٦ مل واسم الجهة المعبئة M/s. Sheikh Attar Ahmad. المكونات الكاملة وبلد المنشأ وتاريخ الانتهاء غير مؤكدة من الصور."
  },
  P003: {
    en: "Veetgold Snail White Skincare Bottle 7 Days",
    ar: "فيتجولد سنيل وايت عبوة للعناية بالبشرة 7 Days",
    kind: 'beauty',
    titleEn: "Veetgold Snail White Skincare Bottle",
    titleAr: "فيتجولد سنيل وايت للعناية بالبشرة",
    shortEn: "Veetgold Snail White skincare bottle with a gold-tone cap; label shows Snail White and 7 Days.",
    shortAr: "عبوة فيتجولد سنيل وايت للعناية بالبشرة بغطاء ذهبي، وعليها عبارتا Snail White و7 Days.",
    descEn: "Veetgold Snail White skincare product in a clear bottle with a gold-tone cap. The label shows 'Snail White' and '7 Days'. Ingredients, volume and expiry date are not verified from the photos.",
    descAr: "عبوة فيتجولد سنيل وايت للعناية بالبشرة بغطاء ذهبي اللون. تظهر على العبوة عبارتا Snail White و7 Days. المكونات والحجم وتاريخ الانتهاء غير مؤكدة من الصور."
  },
  P044: {
    en: "Palmer's Hair Food Formula 250 g",
    ar: "بالمرز كريم مغذي للشعر ٢٥٠ جم",
    kind: 'beauty',
    titleEn: "Palmer's Hair Food Formula 250 g",
    titleAr: "بالمرز كريم مغذي للشعر ٢٥٠ جم",
    shortEn: "Palmer's Hair Food Formula 250 g jar with vitamins A, B and E plus protein named on the label.",
    shortAr: "كريم بالمرز Hair Food Formula بحجم ٢٥٠ جم، مع ذكر فيتامينات A وB وE والبروتين على العبوة.",
    descEn: "Palmer's Hair Food Formula in a 250 g (8.8 oz) jar. The label names vitamins A, B and E plus protein and describes the formula as nourishing and conditioning for hair and scalp. Full ingredient list and expiry date are not confirmed from the photos.",
    descAr: "كريم بالمرز Hair Food Formula بحجم ٢٥٠ جم. تذكر العبوة فيتامينات A وB وE مع البروتين وتصف الكريم كمغذٍ وملطف للشعر وفروة الرأس. قائمة المكونات الكاملة وتاريخ الانتهاء غير مؤكدين من الصور."
  },
  P045: {
    en: "Paris Collection Cactus Hair Cream",
    ar: "باريس كولكشن كريم شعر الصبار",
    kind: 'beauty',
    titleEn: "Paris Collection Cactus Hair Cream",
    titleAr: "باريس كولكشن كريم شعر الصبار",
    shortEn: "Cactus Hair Cream from Paris Collection with almond oil and neem extract named on the jar label.",
    shortAr: "كريم شعر الصبار من باريس كولكشن، مع ذكر زيت اللوز وخلاصة النيم على العبوة.",
    descEn: "Cactus Hair Cream from Paris Collection. The jar label names almond oil and neem extract and describes hair fall control. Volume, full ingredient list and expiry date are not confirmed from the photos.",
    descAr: "كريم شعر الصبار من باريس كولكشن. تذكر العبوة زيت اللوز وخلاصة النيم وتصف المنتج للتحكم في تساقط الشعر. الحجم وقائمة المكونات الكاملة وتاريخ الانتهاء غير مؤكدة من الصور."
  },
  P067: {
    en: "LISBO Black Square-Toe Slide Sandals with Gold-Tone Trim",
    ar: "ليزبو صندل أسود مربع المقدمة بخطوط ذهبية",
    kind: 'footwear',
    titleEn: "LISBO Black Square-Toe Slide Sandals",
    titleAr: "ليزبو صندل أسود مربع المقدمة",
    shortEn: "LISBO black square-toe slide sandals with two gold-tone trim lines and a low block heel.",
    shortAr: "صندل ليزبو أسود مربع المقدمة بخطين ذهبيين وكعب منخفض.",
    descEn: "LISBO black square-toe slide sandals with a wide vamp, two gold-tone trim lines and a low block heel. The LISBO name is printed on the insole. Material and size are not verified from the photos.",
    descAr: "صندل ليزبو أسود مربع المقدمة بحزام عريض وخطين بلون ذهبي وكعب منخفض. اسم LISBO مطبوع على البطانة. الخامة والمقاس غير مؤكدين من الصور."
  },
  P072: {
    en: "Two-Tone Quartz Wristwatch with Gold-Tone Dial",
    ar: "ساعة يد كوارتز بتصميم ذهبي وفضي",
    kind: 'watch',
    titleEn: "Two-Tone Quartz Wristwatch",
    titleAr: "ساعة يد كوارتز بلونين ذهبي وفضي",
    shortEn: "Quartz wristwatch with a gold-tone dial and two-tone metal link strap.",
    shortAr: "ساعة يد كوارتز بميناء ذهبي اللون وسوار معدني بلونين ذهبي وفضي.",
    descEn: "Quartz wristwatch with a gold-tone round dial and a two-tone metal link strap. The dial is printed with QUARTZ and has clear decorative hour markers. The brand name is not clear enough to confirm. Strap material, case size and water resistance are not verified from the photos.",
    descAr: "ساعة يد كوارتز بميناء دائري ذهبي اللون وسوار معدني بلونين ذهبي وفضي. تتضمن الميناء عبارة QUARTZ ومؤشرات ساعات زخرفية شفافة. اسم العلامة التجارية غير واضح بما يكفي للتأكيد. خامة السوار ومقاس العلبة ومقاومة الماء غير مؤكدة من الصور."
  },
  P083: {
    en: "5G TIME Beige Slide Sandals with Wide Straps",
    ar: "صندل بيج بسيور عريضة من 5G TIME",
    kind: 'footwear',
    titleEn: "5G TIME Beige Slide Sandals",
    titleAr: "صندل بيج بسيور عريضة من 5G TIME",
    shortEn: "Beige slide sandals with two wide straps, stitched edges and the 5G TIME mark on the insole.",
    shortAr: "صندل بيج بسيور عريضة وحواف مخيطة وعلامة 5G TIME على البطانة.",
    descEn: "Beige slide sandals with two wide overlay straps, stitched edges and a lightly textured footbed. The insole carries the 5G TIME mark. Material and size are not verified from the photos.",
    descAr: "صندل بيج بسيور عريضة وحواف مخيطة وبطانة ذات ملمس خفيف. تظهر علامة 5G TIME على البطانة. الخامة والمقاس غير مؤكدين من الصور."
  },
  P086: {
    en: "in sole Black Double-Buckle Slide Sandals",
    ar: "in sole صندل أسود بإبزيمين",
    kind: 'footwear',
    titleEn: "in sole Black Double-Buckle Slide Sandals",
    titleAr: "in sole صندل أسود بإبزيمين",
    shortEn: "in sole black slide sandals with two wide straps and two buckles.",
    shortAr: "صندل أسود من in sole بحزامين عريضين وإبزيمين.",
    descEn: "Black slide sandals from in sole with two wide straps, two buckles and a molded footbed. The brand mark 'in sole premium quality' appears on the tag and insole. Material and size are not verified from the photos.",
    descAr: "صندل أسود من in sole بحزامين عريضين وإبزيمين وبطانة مشكّلة. تظهر علامة in sole premium quality على البطاقة والبطانة. الخامة والمقاس غير مؤكدين من الصور."
  },
  P106: {
    en: "Sage Green Long-Sleeve Polo Shirt",
    ar: "قميص بولو بأكمام طويلة أخضر زيتي",
    kind: 'shirt',
    titleEn: "Sage Green Long-Sleeve Polo Shirt",
    titleAr: "قميص بولو بأكمام طويلة أخضر زيتي",
    shortEn: "Sage green long-sleeve polo shirt with a textured knit-look surface and ribbed cuffs and hem.",
    shortAr: "قميص بولو بأكمام طويلة أخضر زيتي بملمس محبوك وأساور وحافة مضلعة.",
    descEn: "Sage green long-sleeve polo shirt with a textured knit-look surface, ribbed collar, button placket, ribbed cuffs and ribbed hem. Brand, fabric composition and size are not verified from the photos.",
    descAr: "قميص بولو بأكمام طويلة بلون أخضر زيتي وملمس محبوك وزر أمامي وأساور وحافة سفلية مضلعة. العلامة التجارية والخامة والمقاس غير مؤكدة من الصور."
  },
  P109: {
    en: "Runwin Beige Long-Sleeve Slim-Fit Shirt 3XL",
    ar: "رنوين قميص بيج بأكمام طويلة وقصة ضيقة مقاس 3XL",
    kind: 'shirt',
    titleEn: "Runwin Beige Long-Sleeve Slim-Fit Shirt 3XL",
    titleAr: "رنوين قميص بيج بأكمام طويلة وقصة ضيقة 3XL",
    shortEn: "Runwin beige long-sleeve button-down shirt in a slim fit, size 3XL per collar label.",
    shortAr: "قميص رنوين بيج بأكمام طويلة وقصة ضيقة، مقاس 3XL حسب بطاقة الرقبة.",
    descEn: "Beige long-sleeve button-down shirt from Runwin in a slim fit. The collar label reads 'RW Runwin', 'SLIM FIT' and size '3XL'. Fabric composition is not stated in the photos.",
    descAr: "قميص بيج بأكمام طويلة وأزرار من رنوين بقصة ضيقة. تظهر على بطاقة الرقبة علامة RW Runwin وSlim Fit ومقاس 3XL. الخامة غير مذكورة في الصور."
  }
};

const GROUP_RECORDS: Record<string, CatalogEnrichmentRecord> = {
  P002: { en: "Carotone Lotion Bottle", ar: "لوشن كاروتون", kind: "beauty" },
  P004: { en: "Veetgold Carrot Oil", ar: "زيت الجزر من فيتجولد", kind: "beauty" },
  P005: { en: "ORS Olive Oil Relaxer Kit", ar: "طقم فرد الشعر بزيت الزيتون من ORS", kind: "beauty" },
  P006: { en: "Cocoderm Cream Jar", ar: "كريم كوكوديرم في وعاء", kind: "beauty" },
  P007: { en: "Silla Silla Cream Jar", ar: "كريم سيلا سيلا في وعاء", kind: "beauty" },
  P008: { en: "Silla Silla and Cocoderm Cream Jars", ar: "عبوتا كريم سيلا سيلا وكوكوديرم", kind: "beauty" },
  P009: { en: "Kojie San Skin Lightening Soap", ar: "صابون كوجي سان لتفتيح البشرة", kind: "soap" },
  P010: { en: "Jaune d'Oeuf 7 Days Egg Yolk Soap", ar: "صابون صفار البيض 7 Days من Jaune d'Oeuf", kind: "soap" },
  P011: { en: "Kalea Exfoliating Soap Box", ar: "صابون كاليا المقشر في علبة", kind: "soap" },
  P012: { en: "Jaune d'Oeuf Face and Body Cream", ar: "كريم الوجه والجسم من Jaune d'Oeuf", kind: "beauty" },
  P013: { en: "Morgan & Thompson Pure Skin Body Cream Tub", ar: "كريم جسم بيور سكين من مورجان آند طومسون", kind: "beauty" },
  P014: { en: "Amaluco-R 4.4% Ointment", ar: "مرهم أمالوكو-آر 4.4%", kind: "beauty" },
  P015: { en: "Fokti Proline Fairness Cream", ar: "كريم فوكتي برولاين للبشرة", kind: "beauty" },
  P016: { en: "Civic Lemon Cream and Civic Cream", ar: "كريم سيفيك بالليمون وكريم سيفيك", kind: "beauty" },
  P017: { en: "Reve d'or Eau de Cologne Natural Spray 80 ml", ar: "عطر كولونيا ريف دور 80 مل", kind: "fragrance" },
  P018: { en: "Sensuel Cream Box", ar: "كريم سينسويل في علبة", kind: "beauty" },
  P020: { en: "Oranvate Gel", ar: "جل أورانفات", kind: "beauty" },
  P021: { en: "Esapharma Movate Cream", ar: "كريم موفيت من إيسافارما", kind: "beauty" },
  P022: { en: "Kenta Bebe Cream Box", ar: "كريم كنتا بيبي في علبة", kind: "beauty" },
  P023: { en: "Blue Cosmetic Cream Tube", ar: "أنبوب كريم تجميلي أزرق", kind: "beauty" },
  P024: { en: "New Clear Skin Balance Gel Wrinkle Remover", ar: "جل نيو كلير لتوازن البشرة ومزيل التجاعيد", kind: "beauty" },
  P025: { en: "Paw Booster Gold Radiance Beautifying Serum", ar: "سيروم باو بوستر جولد للإشراق", kind: "beauty" },
  P026: { en: "The Elf Nano White Dose", ar: "سيروم ذا إلف نانو وايت", kind: "beauty" },
  P027: { en: "Morgan & Thompson Pure Skin Body Lotion", ar: "لوشن جسم بيور سكين من مورجان آند طومسون", kind: "beauty" },
  P028: { en: "2 in 1 Strong Whitening Gold Body Lotion", ar: "لوشن جسم 2 في 1 للتبييض الذهبي", kind: "beauty" },
  P029: { en: "White Secret Body Lotion", ar: "لوشن جسم وايت سيكرت", kind: "beauty" },
  P030: { en: "Jaune d'Oeuf Lait Traitant Clarifiant Lotion", ar: "لوشن ليه تريتانت كلاريفيان من Jaune d'Oeuf", kind: "beauty" },
  P031: { en: "Paw Paw Lotion", ar: "لوشن باو باو", kind: "beauty" },
  P032: { en: "Cocoderm Lotion", ar: "لوشن كوكوديرم", kind: "beauty" },
  P033: { en: "100% Indian Hemp Hair and Scalp Treatment", ar: "علاج الشعر وفروة الرأس بزيت القنب الهندي 100%", kind: "beauty" },
  P034: { en: "Kuza Hair Cream Jar", ar: "كريم شعر كوزا في وعاء", kind: "beauty" },
  P035: { en: "Savon Carotte Carrot Soap", ar: "صابون الجزر سافون كاروت", kind: "soap" },
  P036: { en: "Veetgold Papaya Super Whitening Oil", ar: "زيت البابايا للتبييض الفائق من فيتجولد", kind: "beauty" },
  P037: { en: "Bint El Sudan Eau de Toilette", ar: "عطر بنت السودان أو دو تواليت", kind: "fragrance" },
  P038: { en: "Eau de Cologne Vanilla Box", ar: "عطر كولونيا الفانيليا في علبة", kind: "fragrance" },
  P039: { en: "Krimi Magic Beauty Cream Jar", ar: "كريم كريمي ماجيك للجمال", kind: "beauty" },
  P040: { en: "Lait de Beaute Lotion", ar: "لوشن ليه دي بوتيه", kind: "beauty" },
  P041: { en: "Dhiin Dhiin Slimming Cream", ar: "كريم دين دين للتنحيف", kind: "beauty" },
  P042: { en: "Kush Cream Jar", ar: "كريم كوش في وعاء", kind: "beauty" },
  P043: { en: "Cantu Shea Butter Coconut Curling Cream", ar: "كريم تجعيد الشعر بزبدة الشيا وجوز الهند من كانتو", kind: "beauty" },
  P046: { en: "Paris Collection Hair Cream Jar (Light/Gold Variant)", ar: "كريم شعر باريس كولكشن (النسخة الذهبية الفاتحة)", kind: "beauty" },
  P047: { en: "Paris Collection Hair Cream Jar (Green Variant)", ar: "كريم شعر باريس كولكشن (النسخة الخضراء)", kind: "beauty" },
  P048: { en: "Paris Collection Moroccan Argan Oil Hair Cream", ar: "كريم شعر بزيت الأرغان المغربي من باريس كولكشن", kind: "beauty" },
  P049: { en: "Roushun Papaya Cream", ar: "كريم البابايا من روشون", kind: "beauty" },
  P050: { en: "Red Fox Lanolin Hair Food", ar: "كريم ريد فوكس باللانولين للشعر", kind: "beauty" },
  P051: { en: "DAX Pomade with Lanolin", ar: "ملمع شعر دايكس باللانولين", kind: "beauty" },
  P052: { en: "Red and Gold Cosmetic Cream Jar", ar: "عبوة كريم تجميلي حمراء وذهبية", kind: "beauty" },
  P053: { en: "Beige Flat Sandals with Dark Stone-Tone Buckle", ar: "صنادل مسطحة بيج بإبزيم بلون حجري داكن", kind: "footwear" },
  P054: { en: "Brown Wedge Sandals with Buckle Detail", ar: "صنادل بنية بكعب عالٍ وإبزيم", kind: "footwear" },
  P055: { en: "Black Wedge Sandals with Buckle Detail", ar: "صنادل سوداء بكعب عالٍ وإبزيم", kind: "footwear" },
  P056: { en: "Silver Glitter Sandals with Round Ornament", ar: "صنادل فضية لامعة بزخرفة دائرية", kind: "footwear" },
  P057: { en: "Black Glitter Sandals with Round Ornament", ar: "صنادل سوداء لامعة بزخرفة دائرية", kind: "footwear" },
  P058: { en: "Black Low-Heel Sandals with Silver-Tone Detail", ar: "صنادل سوداء بكعب منخفض وتفاصيل فضية", kind: "footwear" },
  P059: { en: "White and Cream H-Strap Sandals", ar: "صنادل بيضاء وكريمية بحزام H", kind: "footwear" },
  P060: { en: "Gold Bow Square-Toe Sandals", ar: "صنادل مربعة المقدمة ذهبية بقوس", kind: "footwear" },
  P063: { en: "Black and Cream Triangle-Buckle Sandals", ar: "صنادل سوداء وكريمية بإبزيم مثلث", kind: "footwear" },
  P064: { en: "Silver Rhinestone Flat Slide Sandals", ar: "صنادل شرائح فضية مسطحة بالكريستال", kind: "footwear" },
  P065: { en: "Silver Rhinestone Heeled Mule Sandals", ar: "صنادل مولي فضية بالكريستال وكعب", kind: "footwear" },
  P066: { en: "Black Rhinestone Heeled Mule Sandals", ar: "صنادل مولي سوداء بالكريستال وكعب", kind: "footwear" },
  P068: { en: "Off-White Lace-Up Shoes", ar: "حذاء أوف وايت بأربطة", kind: "footwear" },
  P069: { en: "Black Slide Sandals with Chain Detail", ar: "صنادل شرائح سوداء بتفاصيل سلسلة", kind: "footwear" },
  P070: { en: "Gold H-Strap Flat Sandals", ar: "صنادل مسطحة ذهبية بحزام H", kind: "footwear" },
  P071: { en: "Gold Studded Slide Sandals", ar: "صنادل شرائح ذهبية بالمسامير", kind: "footwear" },
  P073: { en: "Packaged Food Pouch with Arabic Label", ar: "كيس طعام مغلف بملصق عربي", kind: "food" },
  P074: { en: "Silver Rhinestone Square-Toe Slide Sandals", ar: "صنادل شرائح فضية مربعة المقدمة بالكريستال", kind: "footwear" },
  P075: { en: "Beige Textured Slide Sandals", ar: "صنادل شرائح بيج بملمس محبب", kind: "footwear" },
  P076: { en: "Brown and Tan Bow Sandals", ar: "صنادل بنية وتان بقوس", kind: "footwear" },
  P077: { en: "Tan and Pink Textured Flip-Flops", ar: "شبشب تان ووردي بملمس محبب", kind: "footwear" },
  P078: { en: "Black Woven-Strap Slide Sandals", ar: "صنادل شرائح سوداء بحزام منسوج", kind: "footwear" },
  P079: { en: "Gray 5G TIME Slide Sandals", ar: "صنادل شرائح رمادية من 5G TIME", kind: "footwear" },
  P080: { en: "Brown 5G TIME Slide Sandals", ar: "صنادل شرائح بنية من 5G TIME", kind: "footwear" },
  P081: { en: "Black AL-HAMMADI Sandals", ar: "صنادل سوداء من الحمادي", kind: "footwear" },
  P082: { en: "Dark Brown 5G TIME Sandals", ar: "صنادل بنية داكنة من 5G TIME", kind: "footwear" },
  P084: { en: "Black Insolite Sandals", ar: "صنادل سوداء من insolite", kind: "footwear" },
  P085: { en: "Black 5G TIME Sandals with Braided-Look Sole", ar: "صنادل سوداء من 5G TIME بنعل بمظهر مضفور", kind: "footwear" },
  P087: { en: "in sole Black Criss-Cross Sandals", ar: "صنادل سوداء من in sole بتصميم متقاطع", kind: "footwear" },
  P088: { en: "in sole Black Two-Strap Sandals", ar: "صنادل سوداء من in sole بحزامين", kind: "footwear" },
  P089: { en: "Black GAMINER Sneaker-Style Sandals", ar: "صنادل سوداء بأسلوب الأحذية الرياضية من GAMINER", kind: "footwear" },
  P090: { en: "Dark Brown Buckled Sandals", ar: "صنادل بنية داكنة بإبزيم", kind: "footwear" },
  P091: { en: "Brown GAMINER Woven Sandals", ar: "صنادل بنية منسوجة من GAMINER", kind: "footwear" },
  P092: { en: "Black GAMINER Woven Sandals", ar: "صنادل سوداء منسوجة من GAMINER", kind: "footwear" },
  P093: { en: "Gray and Olive GAMINER Sport Sandals", ar: "صنادل رياضية رمادية وزيتونية من GAMINER", kind: "footwear" },
  P094: { en: "Taupe and Beige GAMINER Sandals", ar: "صنادل تاوب وبيج من GAMINER", kind: "footwear" },
  P095: { en: "Black GAMINER Slip-On Loafers", ar: "حذاء أسود بدون رباط من GAMINER", kind: "footwear" },
  P096: { en: "Black Slip-On Dress Shoes", ar: "حذاء رسمي أسود بدون رباط", kind: "footwear" },
  P097: { en: "White and Light Gray Mesh Lace-Up Sneakers", ar: "أحذية رياضية بيضاء ورمادية فاتحة بشبك وأربطة", kind: "footwear" },
  P098: { en: "Gray Lace-Up Sneakers", ar: "أحذية رياضية رمادية بأربطة", kind: "footwear" },
  P099: { en: "Black Lace-Up Sneakers", ar: "أحذية رياضية سوداء بأربطة", kind: "footwear" },
  P100: { en: "Black Knit Slip-On Sneakers", ar: "أحذية رياضية سوداء محبوكة بدون رباط", kind: "footwear" },
  P101: { en: "Dark Green Scarf or Shawl", ar: "وشاح أخضر داكن", kind: "scarf" },
  P102: { en: "Patterned Scarves Set A", ar: "طقم أوشحة منقشة أ", kind: "scarf", descEn: "Group photo set of several patterned scarves. Each scarf needs an individual name, material and price before it is sold as a separate item.", descAr: "مجموعة صور لعدة أوشحة منقشة. يحتاج كل وشاح إلى اسم وخامة وسعر مستقل قبل بيعه كمنتج منفصل." },
  P103: { en: "Patterned Scarves Set B", ar: "طقم أوشحة منقشة ب", kind: "scarf", descEn: "Group photo set of several patterned scarves. Each scarf needs an individual name, material and price before it is sold as a separate item.", descAr: "مجموعة صور لعدة أوشحة منقشة. يحتاج كل وشاح إلى اسم وخامة وسعر مستقل قبل بيعه كمنتج منفصل." },
  P104: { en: "Patterned Scarves Set C", ar: "طقم أوشحة منقشة ج", kind: "scarf", descEn: "Group photo set of several patterned scarves. Each scarf needs an individual name, material and price before it is sold as a separate item.", descAr: "مجموعة صور لعدة أوشحة منقشة. يحتاج كل وشاح إلى اسم وخامة وسعر مستقل قبل بيعه كمنتج منفصل." },
  P105: { en: "Patterned Scarves Set D", ar: "طقم أوشحة منقشة د", kind: "scarf", descEn: "Group photo set of several patterned scarves. Exact duplicate 'Copy' photo files were removed from the gallery. Each scarf needs an individual name, material and price before it is sold as a separate item.", descAr: "مجموعة صور لعدة أوشحة منقشة. أزيلت ملفات الصور المكررة بأسماء Copy من المعرض. يحتاج كل وشاح إلى اسم وخامة وسعر مستقل قبل بيعه كمنتج منفصل." },
  P107: { en: "Gray Long-Sleeve Button-Down Shirt", ar: "قميص رمادي بأكمام طويلة وأزرار", kind: "shirt" },
  P108: { en: "White Long-Sleeve Button-Down Shirt", ar: "قميص أبيض بأكمام طويلة وأزرار", kind: "shirt" }
};

export const CATALOG_ENRICHMENT: Record<string, CatalogEnrichmentRecord> = {
  ...SAMPLE_COPY,
  ...GROUP_RECORDS
};

export const SAMPLE_GROUP_IDS = Object.keys(SAMPLE_COPY);

function inferKind(en: string, record?: CatalogEnrichmentRecord): EnrichmentKind {
  if (record?.kind) return record.kind;
  const value = en.toLowerCase();
  if (/watch|wristwatch/.test(value)) return 'watch';
  if (/sandals?|mules?|loafers?|flip-flops|sneakers?|shoes?/.test(value)) return 'footwear';
  if (/shirt/.test(value)) return 'shirt';
  if (/scarf|shawl/.test(value)) return 'scarf';
  if (/perfume|attar|cologne|toilette|spray/.test(value)) return 'fragrance';
  if (/food|pouch/.test(value)) return 'food';
  if (/soap/.test(value)) return 'soap';
  if (/lotion|oil|serum|gel|ointment|cream|jar|tub|bottle/.test(value)) return 'beauty';
  return 'general';
}

function buildDescription(
  nameEn: string,
  nameAr: string,
  kind: EnrichmentKind,
  imageCount: number
): { en: string; ar: string; shortEn: string; shortAr: string } {
  const multi = imageCount > 1;
  switch (kind) {
    case 'footwear': {
      const en = `${nameEn}. ${multi ? 'The gallery shows the pair from several angles.' : 'The gallery shows the pair as listed.'} Brand, material, size and stock are not confirmed.`;
      const ar = `${nameAr}. ${multi ? 'يعرض المعرض الحذاء من عدة زوايا.' : 'يعرض المعرض الحذاء كما هو معروض.'} العلامة التجارية والخامة والمقاس والمخزون غير مؤكدة.`;
      return {
        en,
        ar,
        shortEn: `${nameEn}.${multi ? ' Shown from several angles.' : ''}`,
        shortAr: `${nameAr}.${multi ? ' معروض من عدة زوايا.' : ''}`
      };
    }
    case 'beauty':
    case 'soap': {
      const productWord = kind === 'soap' ? 'Soap' : 'Skincare product';
      const en = `${nameEn}. ${productWord} shown in its packaging in the gallery. Read the label for ingredients and directions. Ingredients, volume, expiry date and skin suitability are not confirmed.`;
      const ar = `${nameAr}. منتج للعناية يظهر بعبوته في المعرض. راجع الملصق لمعرفة المكونات وطريقة الاستخدام. المكونات والحجم وتاريخ الانتهاء وملاءمة البشرة غير مؤكدة.`;
      return {
        en,
        ar,
        shortEn: `${nameEn}.${multi ? ' Packaging shown from several angles.' : ' Packaging shown in the gallery.'}`,
        shortAr: `${nameAr}.${multi ? ' العبوة معروضة من عدة زوايا.' : ' العبوة معروضة في المعرض.'}`
      };
    }
    case 'fragrance': {
      const en = `${nameEn}. Fragrance product shown in its original box or bottle. Scent notes, concentration, ingredients and expiry date are not confirmed.`;
      const ar = `${nameAr}. منتج عطري يظهر في علبته أو عبوته الأصلية. المكونات العطرية والتركيز والمكونات وتاريخ الانتهاء غير مؤكدة.`;
      return {
        en,
        ar,
        shortEn: `${nameEn}. Fragrance in original packaging.`,
        shortAr: `${nameAr}. عطر بعبوته الأصلية.`
      };
    }
    case 'watch': {
      const en = `${nameEn}. Wristwatch shown in the product gallery. Brand, strap material, case size and water resistance are not confirmed.`;
      const ar = `${nameAr}. ساعة يد تظهر في معرض المنتج. العلامة التجارية وخامة السوار ومقاس العلبة ومقاومة الماء غير مؤكدة.`;
      return {
        en,
        ar,
        shortEn: `${nameEn}. Shown in the product gallery.`,
        shortAr: `${nameAr}. معروضة في معرض المنتج.`
      };
    }
    case 'shirt': {
      const en = `${nameEn}. Apparel item shown in the product gallery. Fabric composition, exact size and care instructions are not confirmed.`;
      const ar = `${nameAr}. قطعة ملابس تظهر في معرض المنتج. الخامة والمقاس الدقيق وتعليمات العناية غير مؤكدة.`;
      return {
        en,
        ar,
        shortEn: `${nameEn}. Apparel item in the product gallery.`,
        shortAr: `${nameAr}. قطعة ملابس في معرض المنتج.`
      };
    }
    case 'scarf': {
      const en = `${nameEn}. Dark green scarf or shawl shown in a single photo. Fabric, size and style are not confirmed.`;
      const ar = `${nameAr}. وشاح أخضر داكن يظهر في صورة واحدة. الخامة والمقاس والتصميم غير مؤكدة.`;
      return {
        en,
        ar,
        shortEn: `${nameEn}. Single photo listing.`,
        shortAr: `${nameAr}. معروض بصورة واحدة.`
      };
    }
    case 'food': {
      const en = `${nameEn}. Packaged food pouch with an Arabic label. Brand, ingredients, allergens and expiry date are not confirmed from the photos.`;
      const ar = `${nameAr}. كيس طعام مغلف بملصق عربي. العلامة التجارية والمكونات ومسببات الحساسية وتاريخ الانتهاء غير مؤكدة من الصور.`;
      return {
        en,
        ar,
        shortEn: `${nameEn}. Label details need review.`,
        shortAr: `${nameAr}. تفاصيل الملصق تحتاج إلى مراجعة.`
      };
    }
    default: {
      const en = `${nameEn}. Product details such as brand, material and size are not confirmed.`;
      const ar = `${nameAr}. تفاصيل المنتج مثل العلامة التجارية والخامة والمقاس غير مؤكدة.`;
      return { en, ar, shortEn: nameEn, shortAr: nameAr };
    }
  }
}

function normalizeLookup(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ')
    .trim();
}

const EN_LOOKUP = new Map<string, string>();
for (const [groupId, record] of Object.entries(CATALOG_ENRICHMENT)) {
  EN_LOOKUP.set(normalizeLookup(record.en), groupId);
  if (record.titleEn) EN_LOOKUP.set(normalizeLookup(record.titleEn), groupId);
}

/**
 * Strip QA/audit noise that must never be shown to customers.
 * Variant words such as "Light/Gold Variant" are kept because they identify a real SKU.
 */
export function stripQaNameNoise(raw: string): string {
  let value = String(raw || '').replace(/\s+/g, ' ').trim();
  value = value.replace(/\s*\((?:[^()]*(?:brand|label|unverified|unclear|unreadable|mixed photos|multi-product|multi-bottle|second set|includes duplicate|copy|photos?|variant|mark)[^()]*)\)/gi, ' ');
  value = value.replace(/\s*[-–—]?\s*Copy(?:\s*[-–—]?\s*\(?\d+\)?)?/gi, ' ');
  value = value.replace(/\s+/g, ' ').replace(/\s*[-–—]\s*$/g, '').trim();
  if (value) value = value.charAt(0).toUpperCase() + value.slice(1);
  return value;
}

export function getCatalogKind(groupId: string | undefined, fallbackName: string): string {
  const key = groupId && CATALOG_ENRICHMENT[groupId]
    ? groupId
    : resolveGroupIdForName(fallbackName);
  if (!key) return '';
  const record = CATALOG_ENRICHMENT[key];
  return inferKind(record.en, record);
}

export function resolveGroupIdForName(name: string): string | undefined {
  const cleaned = normalizeLookup(stripQaNameNoise(name));
  return EN_LOOKUP.get(cleaned);
}

export function getCatalogCopy(
  groupId: string | undefined,
  fallbackName: string,
  imageCount: number
): CatalogCopy | null {
  const key = groupId && CATALOG_ENRICHMENT[groupId]
    ? groupId
    : resolveGroupIdForName(fallbackName);
  if (!key) return null;

  const record = CATALOG_ENRICHMENT[key];
  const kind = inferKind(record.en, record);
  const generated = buildDescription(record.en, record.ar, kind, imageCount);
  const descriptionEn = record.descEn || generated.en;
  const descriptionAr = record.descAr || generated.ar;
  const shortDescriptionEn = record.shortEn || generated.shortEn;
  const shortDescriptionAr = record.shortAr || generated.shortAr;

  return {
    groupId: key,
    nameEn: record.en,
    nameAr: record.ar,
    titleEn: record.titleEn || record.en,
    titleAr: record.titleAr || record.ar,
    descriptionEn,
    descriptionAr,
    shortDescriptionEn,
    shortDescriptionAr
  };
}
