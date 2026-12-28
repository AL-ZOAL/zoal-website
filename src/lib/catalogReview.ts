/**
 * Reviewed decisions for mixed-product photos and low-confidence catalog groups.
 *
 * - hide_until_review: keep the row out of the public catalog until a reviewer
 *   supplies clean single-product photos and verified copy.
 * - split_into_clean_cards: replace one mixed row with clean single-product cards.
 * - keep_with_review_flag: keep the canonical card and flag the manual checks.
 *
 * No prices or product claims are invented here.
 */

export type CatalogReviewAction = 'hide_until_review' | 'split_into_clean_cards' | 'keep_with_review_flag';

export interface CatalogReviewDecision {
  group_id: string;
  title: string;
  confidence: 'low' | 'medium' | 'high';
  review_notes: string;
  decision: CatalogReviewAction;
  public_visibility: 'hidden_until_review' | 'visible_with_review_flag';
  manual_work: string;
  in_low_confidence_list: boolean;
}

export interface SplitCardCopy {
  source_group_id: 'P016';
  group_id: string;
  friendly_id: string;
  slug: string;
  name_en: string;
  name_ar: string;
  title_en: string;
  title_ar: string;
  description_en: string;
  description_ar: string;
  short_description_en: string;
  short_description_ar: string;
  images: string[];
}

const P016_BASE_URL = 'https://jglveforpqhioxpambbq.supabase.co/storage/v1/object/public/products/products/drafts/zoal-batch-20261224/civic-lemon-cream-and-civic-cream-mixed-photos';

export const MIXED_PRODUCT_SPLIT_CARDS: SplitCardCopy[] = [
  {
    source_group_id: 'P016',
    group_id: 'P016A',
    friendly_id: 'zoal-draft-20261224-24a',
    slug: 'civic-lemon-cream-40-g',
    name_en: 'Civic Lemon Cream 40 g',
    name_ar: 'كريم سيفيك بالليمون ٤٠ جم',
    title_en: 'Civic Lemon Cream 40 g',
    title_ar: 'كريم سيفيك بالليمون ٤٠ جم',
    description_en: 'Civic Lemon Cream in a 40 g tube box, shown in a single-product photo. Full label details, ingredients, expiry date and sale eligibility are not confirmed from the photos.',
    description_ar: 'كريم سيفيك بالليمون في علبة أنبوب ٤٠ جم، معروض بصورة لمنتج واحد. تفاصيل الملصق الكاملة والمكونات وتاريخ الانتهاء وأهلية البيع غير مؤكدة من الصور.',
    short_description_en: 'Civic Lemon Cream in a 40 g tube box, shown alone.',
    short_description_ar: 'كريم سيفيك بالليمون في علبة أنبوب ٤٠ جم، معروض بمفرده.',
    images: [`${P016_BASE_URL}/IMG_20260614_220034.webp`]
  },
  {
    source_group_id: 'P016',
    group_id: 'P016B',
    friendly_id: 'zoal-draft-20261224-24b',
    slug: 'civic-cream-40-g',
    name_en: 'Civic Cream 40 g',
    name_ar: 'كريم سيفيك ٤٠ جم',
    title_en: 'Civic Cream 40 g',
    title_ar: 'كريم سيفيك ٤٠ جم',
    description_en: 'Civic Cream in a 40 g tube box, shown in a single-product photo. Full label details, ingredients, expiry date and sale eligibility are not confirmed from the photos.',
    description_ar: 'كريم سيفيك في علبة أنبوب ٤٠ جم، معروض بصورة لمنتج واحد. تفاصيل الملصق الكاملة والمكونات وتاريخ الانتهاء وأهلية البيع غير مؤكدة من الصور.',
    short_description_en: 'Civic Cream in a 40 g tube box, shown alone.',
    short_description_ar: 'كريم سيفيك في علبة أنبوب ٤٠ جم، معروض بمفرده.',
    images: [`${P016_BASE_URL}/IMG_20260614_220040.webp`]
  }
];

export const P016_EXCLUDED_MIXED_IMAGES = [
  `${P016_BASE_URL}/IMG_20260614_220027.webp`,
  `${P016_BASE_URL}/IMG_20260614_220050.webp`,
  `${P016_BASE_URL}/IMG_20260614_220057.webp`
];

export const CATALOG_REVIEW_DECISIONS: CatalogReviewDecision[] = [
  {
    group_id: 'P002',
    title: 'Carotone lotion bottle',
    confidence: 'medium',
    review_notes: 'Single image; full label/volume needs review.',
    decision: 'keep_with_review_flag',
    public_visibility: 'visible_with_review_flag',
    manual_work: 'Confirm full label, volume and ingredients from a clear photo; confirm price and stock.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P008',
    title: 'Mixed stack: Silla Silla and Cocoderm jars',
    confidence: 'low',
    review_notes: 'Multi-product photo; split or exclude from product galleries.',
    decision: 'hide_until_review',
    public_visibility: 'hidden_until_review',
    manual_work: 'Split Silla Silla and Cocoderm into separate cards with single-product photos; confirm brands, labels and price.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P012',
    title: "Jaune d'Oeuf face and body cream jar",
    confidence: 'medium',
    review_notes: 'Single jar photo; possible relation to P010/P019 needs review.',
    decision: 'keep_with_review_flag',
    public_visibility: 'visible_with_review_flag',
    manual_work: 'Confirm the jar/box relationship to P010 and the merged P019 box; verify label details and price.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P016',
    title: 'Civic Lemon Cream and Civic Cream (mixed photos)',
    confidence: 'low',
    review_notes: 'Multiple products in same shots; split per SKU before import.',
    decision: 'split_into_clean_cards',
    public_visibility: 'visible_with_review_flag',
    manual_work: 'Split into two clean cards using only single-product photos; exclude the three mixed shots; confirm medicine wording, sale eligibility and price.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P023',
    title: 'Blue cosmetic cream tube (brand unclear)',
    confidence: 'low',
    review_notes: 'Label not readable; needs review.',
    decision: 'keep_with_review_flag',
    public_visibility: 'visible_with_review_flag',
    manual_work: 'Identify the brand and product name from a clear label photo; confirm volume and price.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P024',
    title: 'New Clear Skin Balance Gel Wrinkle Remover',
    confidence: 'medium',
    review_notes: 'Single box; cosmetic wording needs review.',
    decision: 'keep_with_review_flag',
    public_visibility: 'visible_with_review_flag',
    manual_work: 'Review the cosmetic wording and claims; confirm label details, volume and price.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P036',
    title: 'Veetgold Papaya Super Whitening Oil (multi-bottle photo)',
    confidence: 'medium',
    review_notes: 'One photo shows three bottles; needs clean single-product main image.',
    decision: 'hide_until_review',
    public_visibility: 'hidden_until_review',
    manual_work: 'Replace the three-bottle photo with a clean single-product image; confirm volume, label details and price.',
    in_low_confidence_list: false
  },
  {
    group_id: 'P038',
    title: 'Eau de Cologne Vanilla box (brand unclear)',
    confidence: 'low',
    review_notes: 'Brand name not legible; needs review.',
    decision: 'keep_with_review_flag',
    public_visibility: 'visible_with_review_flag',
    manual_work: 'Identify the brand from the box; confirm cologne name, volume and price.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P041',
    title: 'Dhiin Dhiin Slimming Cream',
    confidence: 'high',
    review_notes: 'Five tub views; cosmetic wording needs review.',
    decision: 'keep_with_review_flag',
    public_visibility: 'visible_with_review_flag',
    manual_work: 'Review the slimming wording and claims; confirm label details, volume and price.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P052',
    title: 'Red and gold cosmetic jar (label unclear)',
    confidence: 'low',
    review_notes: 'Label not readable; needs review.',
    decision: 'keep_with_review_flag',
    public_visibility: 'visible_with_review_flag',
    manual_work: 'Identify the brand and label text from a clear photo; confirm volume and price.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P058',
    title: 'Black low-heel sandals with silver-tone detail',
    confidence: 'medium',
    review_notes: 'Two photos; grouping needs review.',
    decision: 'keep_with_review_flag',
    public_visibility: 'visible_with_review_flag',
    manual_work: 'Confirm both photos show one pair; verify brand, material, size and price.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P059',
    title: 'White and cream H-strap sandals',
    confidence: 'medium',
    review_notes: 'May contain two heel variants; review before import.',
    decision: 'keep_with_review_flag',
    public_visibility: 'visible_with_review_flag',
    manual_work: 'Confirm whether this is one heel variant or two products; verify material, size and price.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P060',
    title: 'Gold bow square-toe sandals',
    confidence: 'medium',
    review_notes: 'Possible color variants in same sequence; review.',
    decision: 'keep_with_review_flag',
    public_visibility: 'visible_with_review_flag',
    manual_work: 'Confirm whether the sequence has color variants; P062 is merged as a duplicate; verify material, size and price.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P069',
    title: 'Black slide sandals with chain detail',
    confidence: 'high',
    review_notes: 'Nine photos; insole text needs review before using as brand.',
    decision: 'keep_with_review_flag',
    public_visibility: 'visible_with_review_flag',
    manual_work: 'Confirm insole text before using it as a brand; verify material, size and price.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P073',
    title: 'Packaged food pouch with Arabic label (brand unreadable)',
    confidence: 'low',
    review_notes: 'Two photos; label details and category need review.',
    decision: 'keep_with_review_flag',
    public_visibility: 'visible_with_review_flag',
    manual_work: 'Read the Arabic label to confirm product name, brand, ingredients, allergens, expiry, category and price.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P077',
    title: 'Tan and pink textured flip-flops',
    confidence: 'medium',
    review_notes: 'Four photos; confirm whether one product or two colors.',
    decision: 'keep_with_review_flag',
    public_visibility: 'visible_with_review_flag',
    manual_work: 'Confirm whether this is one product or two color variants; verify material, sizes and price.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P090',
    title: 'Dark brown buckled sandals',
    confidence: 'medium',
    review_notes: 'Six photos; brand needs review.',
    decision: 'keep_with_review_flag',
    public_visibility: 'visible_with_review_flag',
    manual_work: 'Confirm the brand from the insole or tag; verify material, size and price.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P101',
    title: 'Dark green scarf or shawl',
    confidence: 'low',
    review_notes: 'Single photo; material and product type need review.',
    decision: 'keep_with_review_flag',
    public_visibility: 'visible_with_review_flag',
    manual_work: 'Confirm product type (scarf or shawl), material, dimensions and price.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P102',
    title: 'Patterned scarves set A (multi-product photos)',
    confidence: 'low',
    review_notes: 'Multiple distinct scarves in group shots; split into variants or separate products.',
    decision: 'hide_until_review',
    public_visibility: 'hidden_until_review',
    manual_work: 'Split each patterned scarf into its own card with a single-product photo; confirm names, materials and prices.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P103',
    title: 'Patterned scarves set B (multi-product photos)',
    confidence: 'low',
    review_notes: 'Multiple distinct scarves in group shots; split before import.',
    decision: 'hide_until_review',
    public_visibility: 'hidden_until_review',
    manual_work: 'Split each patterned scarf into its own card with a single-product photo; confirm names, materials and prices.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P104',
    title: 'Patterned scarves set C (multi-product photos)',
    confidence: 'low',
    review_notes: 'Multiple distinct scarves in group shots; split before import.',
    decision: 'hide_until_review',
    public_visibility: 'hidden_until_review',
    manual_work: 'Split each patterned scarf into its own card with a single-product photo; confirm names, materials and prices.',
    in_low_confidence_list: true
  },
  {
    group_id: 'P105',
    title: 'Patterned scarves set D (multi-product photos, includes duplicate/Copy filenames)',
    confidence: 'low',
    review_notes: 'Multiple scarves. 7 exact duplicate files in #481-490 (3 hash groups); deduplicate and split before import. #479-480 are unique views.',
    decision: 'hide_until_review',
    public_visibility: 'hidden_until_review',
    manual_work: 'Duplicate Copy files are removed. Split each patterned scarf into its own card with a single-product photo; confirm names, materials and prices.',
    in_low_confidence_list: true
  }
];

export const HIDDEN_UNTIL_REVIEW_GROUPS = CATALOG_REVIEW_DECISIONS
  .filter((decision) => decision.decision === 'hide_until_review')
  .map((decision) => decision.group_id);

export const SPLIT_SOURCE_GROUPS: string[] = Array.from(new Set<string>(MIXED_PRODUCT_SPLIT_CARDS.map((card) => card.source_group_id)));

export function isHiddenUntilReviewGroup(groupId: unknown): boolean {
  const key = String(groupId || '').trim().toUpperCase();
  return !!key && HIDDEN_UNTIL_REVIEW_GROUPS.includes(key);
}

export function isSplitSourceGroup(groupId: unknown): boolean {
  const key = String(groupId || '').trim().toUpperCase();
  return !!key && SPLIT_SOURCE_GROUPS.includes(key);
}

export function getReviewDecision(groupId: unknown): CatalogReviewDecision | undefined {
  const key = String(groupId || '').trim().toUpperCase();
  return CATALOG_REVIEW_DECISIONS.find((decision) => decision.group_id === key);
}
