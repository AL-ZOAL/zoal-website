/**
 * Applies the reviewed dry-run manifest (out/dedup-manifest.json) to catalog rows.
 *
 * Used by GET /api/products so the public API, admin product list and storefront
 * all see one canonical record per physical product:
 * - duplicate rows listed in manifest merges are removed from the list,
 * - their gallery images are moved into the canonical row (primary image first),
 * - the reviewed EN/AR name, title and description replace raw QA-titled copy,
 * - prices and all unrelated product fields stay untouched.
 *
 * The database rows are not deleted or overwritten by this module.
 */
import {
  collectProductImages,
  normalizeImageKey
} from '../src/lib/productDedup.ts';
import { getCatalogCopy } from '../src/lib/productCatalogEnrichment.ts';
import { buildCatalogSeo } from '../src/lib/catalogSeo.ts';
import { PRODUCT_DEDUP_MANIFEST } from './productDedupManifest.generated.ts';

type AnyProduct = Record<string, any>;

interface ReviewedMergeRule {
  canonicalGroupId: string;
  canonicalId: string;
  keptSlug: string;
  mergedIds: string[];
  mergedGroups: string[];
  confidenceScore: number;
}

const manifest = PRODUCT_DEDUP_MANIFEST as {
  generatedAt: string;
  source: string;
  merges: ReviewedMergeRule[];
  products: Array<Record<string, any>>;
  hiddenGroupIds?: string[];
  splits?: Array<Record<string, any>>;
};

interface SplitCardRule {
  source_group_id: string;
  group_id: string;
  friendly_id: string;
  canonical_id: string;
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

const copyByGroupId = new Map<string, Record<string, any>>();
for (const product of manifest.products) {
  const groupId = String(product.group_id || '').trim().toUpperCase();
  if (!groupId) continue;
  copyByGroupId.set(groupId, product);
}

const hiddenGroupIds = new Set<string>(
  (manifest.hiddenGroupIds || []).map((groupId) => String(groupId || '').trim().toUpperCase()).filter(Boolean)
);

const splitCardsBySourceGroup = new Map<string, SplitCardRule[]>();
const splitCardGroupIds = new Set<string>();
for (const split of (manifest.splits || []) as SplitCardRule[]) {
  const sourceGroup = String(split.source_group_id || '').trim().toUpperCase();
  if (!sourceGroup) continue;
  const list = splitCardsBySourceGroup.get(sourceGroup) || [];
  list.push(split);
  splitCardsBySourceGroup.set(sourceGroup, list);
  const cardGroup = String(split.group_id || '').trim().toUpperCase();
  if (cardGroup) splitCardGroupIds.add(cardGroup);
}

// Merge rules are matched by group_id, never by manifest UUID. Draft rows were
// inserted in a different order, so some live UUIDs collide with other groups'
// manifest UUIDs even though group_id is stable and reviewed.
const mergedGroupToCanonicalGroup = new Map<string, string>();
for (const merge of manifest.merges) {
  const canonicalGroup = String(merge.canonicalGroupId || '').trim().toUpperCase();
  if (!canonicalGroup) continue;
  for (const mergedGroup of merge.mergedGroups || []) {
    const key = String(mergedGroup || '').trim().toUpperCase();
    if (key) mergedGroupToCanonicalGroup.set(key, canonicalGroup);
  }
}

function groupIdOf(product: AnyProduct): string {
  const nested = product?.data && typeof product.data === 'object' ? product.data.group_id : undefined;
  const raw = product?.group_id ?? product?.groupId ?? nested;
  return typeof raw === 'string' ? raw.trim().toUpperCase() : '';
}

function canonicalGroupFor(product: AnyProduct): string {
  const groupId = groupIdOf(product);
  if (groupId && mergedGroupToCanonicalGroup.has(groupId)) {
    return mergedGroupToCanonicalGroup.get(groupId) as string;
  }
  return groupId;
}

function copyFieldsFromManifest(groupId: string): Record<string, any> | null {
  const reviewed = groupId ? copyByGroupId.get(groupId) : undefined;
  if (!reviewed) return null;
  return {
    name: reviewed.name_en,
    nameEn: reviewed.name_en,
    name_en: reviewed.name_en,
    nameAr: reviewed.name_ar,
    name_ar: reviewed.name_ar,
    title_en: reviewed.title_en,
    titleEn: reviewed.title_en,
    title_ar: reviewed.title_ar,
    titleAr: reviewed.title_ar,
    description: reviewed.description_en,
    description_en: reviewed.description_en,
    description_ar: reviewed.description_ar,
    descriptionAr: reviewed.description_ar,
    shortDescription: reviewed.short_description_en,
    short_description: reviewed.short_description_en,
    short_description_ar: reviewed.short_description_ar,
    shortDescriptionAr: reviewed.short_description_ar,
    seoMetaTitle: `${reviewed.title_en} | ZOAL`,
    seoMetaDesc: reviewed.short_description_en
  };
}

// Deterministic bilingual SEO is attached after copy review for every catalog row,
// including published products and rows without a dedup manifest group.
function applyCatalogSeo(product: AnyProduct, imageCount: number): AnyProduct {
  const groupId = canonicalGroupFor(product) || groupIdOf(product);
  const images = collectProductImages(product);
  const nameEn = product.nameEn || product.name_en || product.name;
  const nameAr = product.nameAr || product.name_ar || nameEn;
  const titleEn = product.title_en || product.titleEn || nameEn;
  const titleAr = product.title_ar || product.titleAr || nameAr;
  const shortDescriptionEn = product.shortDescription || product.short_description || product.short_description_en || product.subDescription || '';
  const shortDescriptionAr = product.short_description_ar || product.shortDescriptionAr || '';
  const descriptionEn = product.description_en || product.description || shortDescriptionEn || nameEn;
  const descriptionAr = product.description_ar || product.descriptionAr || shortDescriptionAr;
  const seo = buildCatalogSeo({
    groupId,
    category: product.category,
    nameEn,
    nameAr,
    titleEn,
    titleAr,
    shortDescriptionEn,
    shortDescriptionAr,
    descriptionEn,
    descriptionAr,
    images,
    imageCount
  });
  return {
    ...product,
    // Legacy and custom rows can miss one language. Keep both language fields
    // populated so admin and storefront cards always expose bilingual copy.
    name: nameEn,
    nameEn,
    name_en: nameEn,
    nameAr,
    name_ar: nameAr,
    title_en: titleEn,
    titleEn,
    title_ar: titleAr,
    titleAr,
    description_en: descriptionEn,
    descriptionEn,
    description_ar: descriptionAr || seo.meta_description_ar,
    descriptionAr: descriptionAr || seo.meta_description_ar,
    shortDescription: shortDescriptionEn,
    short_description: shortDescriptionEn,
    short_description_ar: shortDescriptionAr || seo.meta_description_ar,
    shortDescriptionAr: shortDescriptionAr || seo.meta_description_ar,
    seo_title_en: seo.seo_title_en,
    seo_title_ar: seo.seo_title_ar,
    meta_title_en: seo.seo_title_en,
    meta_title_ar: seo.seo_title_ar,
    seo_title: seo.seo_title_en,
    meta_description_en: seo.meta_description_en,
    meta_description_ar: seo.meta_description_ar,
    meta_description: seo.meta_description_en,
    seo_keywords_en: seo.seo_keywords_en,
    seo_keywords_ar: seo.seo_keywords_ar,
    image_alt_en: seo.image_alt_en,
    image_alt_ar: seo.image_alt_ar,
    image_alts_en: seo.image_alts_en,
    image_alts_ar: seo.image_alts_ar,
    alt_text_en: seo.image_alt_en,
    alt_text_ar: seo.image_alt_ar,
    scope: seo.scope,
    seo_category: seo.category,
    // Existing admin/head fields stay populated with the reviewed English copy.
    seoMetaTitle: seo.seo_title_en,
    seoMetaDesc: seo.meta_description_en,
    seoMetaKeywords: seo.seo_keywords_en,
    seoOgTitle: seo.seo_title_en,
    seoOgDesc: seo.meta_description_en
  };
}

function applyReviewedCopy(product: AnyProduct, imageCount: number): AnyProduct {
  const ownGroup = groupIdOf(product);
  const canonicalGroup = canonicalGroupFor(product);
  if (!canonicalGroup) return product;
  // Persisted split cards are real editable draft rows. Their stored copy wins,
  // so admin edits update the same record instead of being overwritten by the manifest.
  if (splitCardGroupIds.has(ownGroup)) return product;

  let copy = copyFieldsFromManifest(canonicalGroup);
  if (!copy) {
    // Fallback for reviewed groups that are not listed in the manifest yet.
    const fallback = getCatalogCopy(canonicalGroup, String(product.nameEn || product.name || ''), imageCount);
    if (!fallback) return product;
    copy = {
      name: fallback.nameEn,
      nameEn: fallback.nameEn,
      name_en: fallback.nameEn,
      nameAr: fallback.nameAr,
      name_ar: fallback.nameAr,
      title_en: fallback.titleEn,
      titleEn: fallback.titleEn,
      title_ar: fallback.titleAr,
      titleAr: fallback.titleAr,
      description: fallback.descriptionEn,
      description_en: fallback.descriptionEn,
      description_ar: fallback.descriptionAr,
      descriptionAr: fallback.descriptionAr,
      shortDescription: fallback.shortDescriptionEn,
      short_description: fallback.shortDescriptionEn,
      short_description_ar: fallback.shortDescriptionAr,
      shortDescriptionAr: fallback.shortDescriptionAr,
      seoMetaTitle: `${fallback.titleEn} | ZOAL`,
      seoMetaDesc: fallback.shortDescriptionEn
    };
  }

  return {
    ...product,
    ...copy,
    group_id: ownGroup || canonicalGroup,
    product_group_id: canonicalGroup,
    price_needs_review: !(Number(product.price) > 0)
  };
}

function mergeRows(canonical: AnyProduct, duplicates: AnyProduct[]): AnyProduct {
  const images = collectProductImages(canonical);
  let mergedImages = images;
  if (duplicates.length > 0) {
    mergedImages = [...images];
    for (const duplicate of duplicates) {
      for (const url of collectProductImages(duplicate)) {
        const key = normalizeImageKey(url, false);
        const exists = mergedImages.some((existing) => normalizeImageKey(existing, false) === key);
        if (!exists) mergedImages.push(url);
      }
    }
  }

  let merged: AnyProduct = {
    ...canonical,
    images: mergedImages,
    image_urls: mergedImages,
    image: mergedImages[0] || canonical.image || '',
    image_url: mergedImages[0] || canonical.image_url || '',
    imageUrl: mergedImages[0] || (canonical as any).imageUrl || '',
    thumbnail: mergedImages[0] || (canonical as any).thumbnail || '',
    gallery: mergedImages
  };

  if (duplicates.length > 0) {
    const mergedIds = duplicates.map((row) => row.id).filter(Boolean);
    const mergedGroups = duplicates.map(groupIdOf).filter(Boolean);
    merged.merged_product_ids = mergedIds;
    merged.merged_from_groups = mergedGroups;

    // Price safety: keep the canonical valid price. If it is missing, reuse a
    // valid price that already exists on a duplicate row. Never invent a price.
    let price = Number(canonical.price);
    if (!(Number.isFinite(price) && price > 0)) {
      const validDuplicatePrice = duplicates
        .map((row) => Number(row.price))
        .find((value) => Number.isFinite(value) && value > 0);
      if (validDuplicatePrice) {
        price = validDuplicatePrice;
        merged.price = price;
      }
    }
  }

  merged = applyReviewedCopy(merged, mergedImages.length);
  return applyCatalogSeo(merged, mergedImages.length);
}

// Mixed-product cards stay out of the public catalog until a reviewer clears them.
function applyReviewVisibility(product: AnyProduct): AnyProduct {
  const groupId = canonicalGroupFor(product) || groupIdOf(product);
  if (!groupId || !hiddenGroupIds.has(groupId)) return product;
  return {
    ...product,
    review_status: 'hidden_until_review',
    hidden_until_review: true,
    catalog_visibility: 'hidden_until_review',
    visibility: 'hidden',
    status: 'Hidden',
    is_active: false,
    isActive: false,
    published: false
  };
}

// Replace a mixed-product row with clean single-product cards from the reviewed manifest.
// Cards that already exist as persisted draft rows are skipped, so the source row
// never creates a second synthetic copy of an editable split card.
function expandSplitCards(merged: AnyProduct, persistedSplitGroups: Set<string>): AnyProduct[] | null {
  const groupId = canonicalGroupFor(merged) || groupIdOf(merged);
  const cards = groupId ? splitCardsBySourceGroup.get(groupId) : undefined;
  if (!cards || cards.length === 0) return null;
  const remainingCards = cards.filter(
    (card) => !persistedSplitGroups.has(String(card.group_id || '').trim().toUpperCase())
  );
  if (remainingCards.length === 0) return [];
  const priceNeedsReview = !(Number(merged.price) > 0);
  return remainingCards.map((card) => {
    const images = (card.images || []).filter(Boolean);
    const cardProduct: AnyProduct = {
      ...merged,
      id: card.canonical_id,
      canonical_id: card.canonical_id,
      friendly_id: card.friendly_id,
      group_id: card.group_id,
      product_group_id: card.group_id,
      source_group_id: card.source_group_id,
      name: card.name_en,
      nameEn: card.name_en,
      name_en: card.name_en,
      nameAr: card.name_ar,
      name_ar: card.name_ar,
      title_en: card.title_en,
      titleEn: card.title_en,
      title_ar: card.title_ar,
      titleAr: card.title_ar,
      description: card.description_en,
      description_en: card.description_en,
      description_ar: card.description_ar,
      descriptionAr: card.description_ar,
      shortDescription: card.short_description_en,
      short_description: card.short_description_en,
      short_description_ar: card.short_description_ar,
      shortDescriptionAr: card.short_description_ar,
      seoSlug: card.slug,
      slug: card.slug,
      images,
      image_urls: images,
      image: images[0] || '',
      image_url: images[0] || '',
      imageUrl: images[0] || '',
      thumbnail: images[0] || '',
      gallery: images,
      merged_product_ids: [],
      merged_from_groups: [],
      review_status: 'split_single_product',
      hidden_until_review: false,
      visibility: 'Public',
      status: merged.status === 'Hidden' ? 'Draft' : merged.status || 'Draft',
      price_needs_review: priceNeedsReview
    };
    return applyCatalogSeo(cardProduct, images.length);
  });
}

export interface CanonicalCatalogResult {
  products: AnyProduct[];
  removedDuplicates: number;
  mergedClusters: number;
  enrichedProducts: number;
}

export function canonicalizeCatalogProducts(products: AnyProduct[]): CanonicalCatalogResult {
  const input = (Array.isArray(products) ? products : []).filter((row) => row && typeof row === 'object');

  const persistedSplitGroups = new Set<string>();
  for (const row of input) {
    const id = groupIdOf(row);
    if (id && splitCardGroupIds.has(id)) persistedSplitGroups.add(id);
  }

  const kept: AnyProduct[] = [];
  const duplicateRows: AnyProduct[] = [];
  for (const row of input) {
    const mergedGroup = groupIdOf(row);
    const isMergedDuplicate = !!mergedGroup && mergedGroupToCanonicalGroup.has(mergedGroup);
    if (isMergedDuplicate) duplicateRows.push(row);
    else kept.push(row);
  }

  const keptByGroup = new Map<string, AnyProduct>();
  for (const row of kept) {
    const groupId = groupIdOf(row);
    if (groupId && !keptByGroup.has(groupId)) keptByGroup.set(groupId, row);
  }

  // Attach duplicates to their canonical row. A duplicate is only removed when
  // its canonical row is present in this response (for example in search results).
  const duplicatesByCanonicalRow = new Map<string, AnyProduct[]>();
  const keptKey = (row: AnyProduct) => String(row.id || groupIdOf(row));
  let removedDuplicates = 0;
  for (const duplicate of duplicateRows) {
    const canonicalGroup = canonicalGroupFor(duplicate);
    const canonicalRow = canonicalGroup ? keptByGroup.get(canonicalGroup) : undefined;
    if (!canonicalRow) {
      // Canonical row is not in this page/filter; keep the row but give it
      // canonical copy and group id so it still reads as one product.
      kept.push(duplicate);
      continue;
    }
    const key = keptKey(canonicalRow);
    const list = duplicatesByCanonicalRow.get(key) || [];
    list.push(duplicate);
    duplicatesByCanonicalRow.set(key, list);
    removedDuplicates++;
  }

  // Preserve original order; duplicates appended above only happen when their
  // canonical row is absent from the response.
  const originalKeptCount = kept.length - duplicateRows.filter((row) => kept.includes(row)).length;
  const ordered = kept.slice(0, originalKeptCount);

  let mergedClusters = 0;
  let enrichedProducts = 0;
  const output = ordered.flatMap((row) => {
    const duplicates = duplicatesByCanonicalRow.get(keptKey(row)) || [];
    if (duplicates.length > 0) mergedClusters++;
    const merged = mergeRows(row, duplicates);
    const splitCards = expandSplitCards(merged, persistedSplitGroups);
    if (splitCards) {
      enrichedProducts += splitCards.length;
      return splitCards;
    }
    if (merged.product_group_id) enrichedProducts++;
    return [applyReviewVisibility(merged)];
  });

  // Rows that were appended because their canonical row was absent.
  const appended = kept.slice(originalKeptCount).flatMap((row) => {
    const merged = mergeRows(row, []);
    const splitCards = expandSplitCards(merged, persistedSplitGroups);
    if (splitCards) {
      enrichedProducts += splitCards.length;
      return splitCards;
    }
    if (merged.product_group_id) enrichedProducts++;
    return [applyReviewVisibility(merged)];
  });

  return {
    products: [...output, ...appended],
    removedDuplicates,
    mergedClusters,
    enrichedProducts
  };
}

export function getProductDedupManifestMeta() {
  return {
    generatedAt: manifest.generatedAt,
    source: manifest.source,
    merges: manifest.merges.length,
    enrichedProducts: manifest.products.length
  };
}
