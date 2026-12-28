import { Product } from '../types';
import {
  getCatalogCopy,
  resolveGroupIdForName,
  stripQaNameNoise
} from './productCatalogEnrichment';

/**
 * Deterministic catalog deduplication + gallery merge.
 *
 * A physical product can appear as several catalog rows (front/side/angle photos,
 * "Copy" files, or audit groups that describe the same SKU). This module:
 * 1. removes duplicate images inside each row (exact "Copy" files, size suffixes),
 * 2. groups rows that are the same physical product,
 * 3. keeps one canonical card and moves every secondary image into its gallery,
 * 4. applies clean bilingual (EN/AR) copy and keeps prices untouched.
 */

export interface DuplicateAliasRule {
  canonicalGroupId: string;
  confidence: number;
  reason: string;
}

/** Reviewed pairs that are the same physical product (from the import audit notes). */
export const GROUP_DUPLICATE_ALIASES: Record<string, DuplicateAliasRule> = {
  P062: {
    canonicalGroupId: 'P060',
    confidence: 0.78,
    reason: 'Audit note flags P062 ("Gold bow sandals (second set)") as likely the same gold bow sandals as P060.'
  },
  P019: {
    canonicalGroupId: 'P012',
    confidence: 0.72,
    reason: 'P019 is the box view of the same Jaune d\'Oeuf face and body cream listed as a jar in P012.'
  }
};

export type CatalogProduct = Product & {
  group_id?: string;
  sample_id?: string;
  friendly_id?: string;
  product_group_id?: string;
  merged_product_ids?: string[];
  merged_from_groups?: string[];
  price_needs_review?: boolean;
  title_en?: string;
  title_ar?: string;
  titleEn?: string;
  titleAr?: string;
  description_en?: string;
  descriptionAr?: string;
  short_description?: string;
  shortDescriptionAr?: string;
  [key: string]: any;
};

export interface DedupMergeEntry {
  canonicalId: string;
  canonicalFriendlyId?: string;
  canonicalGroupId?: string;
  keptSlug: string;
  canonicalName: string;
  mergedIds: string[];
  mergedFriendlyIds: string[];
  mergedGroups: string[];
  mergedImages: string[];
  addedImages: string[];
  confidenceScore: number;
  reasons: string[];
}

export interface ImageDedupEntry {
  productId: string;
  name: string;
  keptImages: string[];
  removedImages: string[];
}

export interface CatalogDedupResult {
  products: CatalogProduct[];
  merges: DedupMergeEntry[];
  imageDedup: ImageDedupEntry[];
  removedCardCount: number;
  duplicateImageCount: number;
}

function toImageUrl(entry: unknown): string {
  if (typeof entry === 'string') return entry.trim();
  if (entry && typeof entry === 'object') {
    const value = entry as Record<string, unknown>;
    return String(value.url || value.public_url || value.src || value.image || '').trim();
  }
  return '';
}

/**
 * Stable image identity used to detect duplicate images.
 * Gallery dedup keeps real alternate angles (they stay in the gallery).
 * Matching mode also strips angle/side/sequence suffixes so two duplicate
 * product rows can be linked by their shared source photo stem.
 */
export function normalizeImageKey(url: string, forMatching = false): string {
  let base = String(url || '').split(/[?#]/)[0].split('/').pop() || '';
  try {
    base = decodeURIComponent(base);
  } catch {
    // Keep the raw filename if it is not valid percent-encoding.
  }
  base = base.toLowerCase().replace(/\.(webp|jpe?g|png|gif|avif|svg)$/i, '');
  base = base.replace(/\s*[-_]*\s*copy(?:\s*[-_ ]?\s*\(?\d+\)?)?/gi, '');
  base = base.replace(/\s*\(\d+\)\s*$/i, '');
  base = base.replace(/[-_](\d{2,5})x(\d{2,5})$/i, '');
  base = base.replace(/\s+/g, ' ').trim();
  if (forMatching) {
    base = base.replace(/[-_](?:angle|view|side|front|back)\d*$/i, '');
    base = base.replace(/[-_](?:1|2|3)$/i, '');
    base = base.replace(/[-_](?:hash|thumb|thumb\d+|preview)$/i, '');
    base = base.replace(/[-_](?:[a-f0-9]{8,})$/i, '');
  }
  return base;
}

export function collectProductImages(product: Partial<CatalogProduct>): string[] {
  const raw: unknown[] = [];
  if (Array.isArray(product.images)) raw.push(...product.images);
  if (Array.isArray(product.image_urls)) raw.push(...product.image_urls);
  if (Array.isArray((product as any).gallery)) raw.push(...(product as any).gallery);
  if (Array.isArray((product as any).image_gallery)) raw.push(...(product as any).image_gallery);
  raw.push(product.image, product.image_url, (product as any).imageUrl, (product as any).thumbnail);

  const result: string[] = [];
  const seen = new Map<string, number>();
  for (const entry of raw) {
    const url = toImageUrl(entry);
    if (!url || url === 'null' || url === 'undefined' || url === 'none') continue;
    const key = normalizeImageKey(url, false);
    if (!key) continue;
    const existingIndex = seen.get(key);
    if (existingIndex !== undefined) {
      // Keep the clean original filename over a "Copy" filename at the same slot.
      // Check the filename only: storage folder slugs may contain words like "copy".
      const fileOf = (value: string) => value.split(/[?#]/)[0].split('/').pop() || '';
      const existingIsCopy = /copy/i.test(fileOf(result[existingIndex]));
      const currentIsCopy = /copy/i.test(fileOf(url));
      if (existingIsCopy && !currentIsCopy) result[existingIndex] = url;
      continue;
    }
    seen.set(key, result.length);
    result.push(url);
  }
  return result;
}

export function resolveCanonicalGroupId(groupId: string | undefined | null): string | undefined {
  let current = String(groupId || '').trim().toUpperCase();
  if (!current) return undefined;
  const visited = new Set<string>();
  while (GROUP_DUPLICATE_ALIASES[current] && !visited.has(current)) {
    visited.add(current);
    current = GROUP_DUPLICATE_ALIASES[current].canonicalGroupId;
  }
  return current;
}

function getProductGroupId(product: Partial<CatalogProduct>): string | undefined {
  const raw = product.group_id || (product as any).groupId || (product as any).data?.group_id;
  const value = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  return value || undefined;
}

function getIdentityName(product: Partial<CatalogProduct>): string {
  return String((product as any).nameEn || (product as any).name_en || product.name || '').trim();
}

const COLOR_WORDS = [
  'black', 'white', 'beige', 'brown', 'dark brown', 'gray', 'grey', 'silver', 'gold',
  'green', 'olive', 'pink', 'tan', 'taupe', 'cream', 'red', 'blue', 'off white',
  'light gray', 'sage green'
];

function colorSignature(name: string): string[] {
  const lower = String(name || '').toLowerCase();
  const found = COLOR_WORDS.filter((color) => new RegExp(`(^|[^a-z])${color.replace(' ', '[ -]')}([^a-z]|$)`).test(lower));
  // Treat gray/grey as the same color.
  return Array.from(new Set(found.map((color) => color === 'grey' ? 'gray' : color)));
}

function nameIdentity(name: string): string {
  // Keep variant words such as "(light/gold variant)" and "(green variant)" so
  // different SKUs of the same product line never collapse into one card.
  return String(name || '')
    .toLowerCase()
    .replace(/\s*\((?:[^()]*(?:brand|label|unverified|unclear|unreadable|mixed photos|multi-product|multi-bottle|second set|includes duplicate|copy|photos?|mark)[^()]*)\)/gi, ' ')
    .replace(/\s*[-–—]?\s*copy(?:\s*[-–—]?\s*\(?\d\)?)?/gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPlainProduct(product: Partial<CatalogProduct>): boolean {
  return !!product && typeof product.id === 'string' && product.id.trim().length > 0;
}

function imageCountOf(product: CatalogProduct): number {
  return Array.isArray(product.images) ? product.images.length : 0;
}

function canonicalRank(a: { product: CatalogProduct; index: number }): number {
  const b = a.product;
  // Prefer verified/sample rows, then rows with more images, then stable ID order.
  const sampleBoost = b.sample_id || b.brandVerification?.startsWith?.('Verified') ? 1 : 0;
  const img = imageCountOf(b);
  return sampleBoost * 1_000_000 + img * 1_000;
}

function betterCanonical(
  a: { product: CatalogProduct; index: number },
  b: { product: CatalogProduct; index: number }
): number {
  const rankDiff = canonicalRank(b) - canonicalRank(a);
  if (rankDiff !== 0) return rankDiff;
  const aFriendly = String(a.product.friendly_id || a.product.id || '');
  const bFriendly = String(b.product.friendly_id || b.product.id || '');
  if (aFriendly !== bFriendly) return aFriendly < bFriendly ? -1 : 1;
  return a.index - b.index;
}

function applyCatalogCopy(product: CatalogProduct): CatalogProduct {
  const currentGroupId = getProductGroupId(product);
  const resolvedGroupId = resolveCanonicalGroupId(currentGroupId);
  const fallbackName = getIdentityName(product);
  const copy = getCatalogCopy(
    resolvedGroupId || currentGroupId,
    fallbackName,
    imageCountOf(product)
  );

  if (!copy) {
    // Unknown or legacy products: only remove QA noise from names.
    const cleaned = stripQaNameNoise(fallbackName);
    if (cleaned && cleaned !== fallbackName) {
      return {
        ...product,
        name: cleaned,
        nameEn: cleaned,
        name_en: cleaned
      };
    }
    return product;
  }

  const hasPositivePrice = Number(product.price) > 0;

  return {
    ...product,
    group_id: currentGroupId || copy.groupId,
    product_group_id: resolvedGroupId || copy.groupId,
    name: copy.nameEn,
    nameEn: copy.nameEn,
    name_en: copy.nameEn,
    nameAr: copy.nameAr,
    name_ar: copy.nameAr,
    titleEn: copy.titleEn,
    title_en: copy.titleEn,
    titleAr: copy.titleAr,
    title_ar: copy.titleAr,
    description: copy.descriptionEn,
    description_en: copy.descriptionEn,
    descriptionAr: copy.descriptionAr,
    description_ar: copy.descriptionAr,
    shortDescription: copy.shortDescriptionEn,
    short_description: copy.shortDescriptionEn,
    shortDescriptionAr: copy.shortDescriptionAr,
    short_description_ar: copy.shortDescriptionAr,
    seoMetaTitle: `${copy.titleEn} | ZOAL`,
    seoMetaDesc: copy.shortDescriptionEn,
    price_needs_review: !hasPositivePrice
  };
}

export function deduplicateCatalogProducts(
  inputProducts: CatalogProduct[],
  options: { enrich?: boolean; flagZeroPrice?: boolean } = {}
): CatalogDedupResult {
  const enrich = options.enrich !== false;
  const flagZeroPrice = options.flagZeroPrice !== false;

  const products = (Array.isArray(inputProducts) ? inputProducts : []).filter(isPlainProduct);
  const parent = products.map((_, index) => index);
  const find = (x: number): number => {
    let root = x;
    while (parent[root] !== root) root = parent[root];
    while (parent[x] !== root) {
      const next = parent[x];
      parent[x] = root;
      x = next;
    }
    return root;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const imageDedup: ImageDedupEntry[] = [];
  const prepared: CatalogProduct[] = products.map((raw) => {
    const originalImages = [
      ...(Array.isArray(raw.images) ? raw.images : []),
      ...(Array.isArray(raw.image_urls) ? raw.image_urls : []),
    ].filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0);
    const images = collectProductImages(raw);
    // Only record real removed duplicates (unique URLs), not image_urls mirrors.
    const uniqueRemoved = Array.from(new Set(originalImages.filter((url) => !images.includes(url))));
    if (uniqueRemoved.length > 0) {
      imageDedup.push({
        productId: raw.id,
        name: getIdentityName(raw),
        keptImages: images,
        removedImages: uniqueRemoved
      });
    }
    return {
      ...raw,
      images,
      image_urls: images,
      image: images[0] || raw.image || '',
      image_url: images[0] || raw.image_url || '',
      imageUrl: images[0] || raw.imageUrl || '',
      thumbnail: images[0] || raw.thumbnail || '',
      gallery: images
    } as CatalogProduct;
  });

  const mergeReasons = new Map<number, string[]>();
  const mergeConfidence = new Map<number, number>();
  // Reasons are keyed by product index so later unions cannot hide them.
  const addReason = (index: number, reason: string, confidence: number) => {
    const list = mergeReasons.get(index) || [];
    if (!list.includes(reason)) list.push(reason);
    mergeReasons.set(index, list);
    mergeConfidence.set(index, Math.max(mergeConfidence.get(index) || 0, confidence));
  };

  // 1) Reviewed alias pairs (e.g. P062 -> P060).
  const byGroupId = new Map<string, number[]>();
  prepared.forEach((product, index) => {
    const gid = getProductGroupId(product);
    if (!gid) return;
    const list = byGroupId.get(gid) || [];
    list.push(index);
    byGroupId.set(gid, list);
  });
  for (const [aliasGroupId, rule] of Object.entries(GROUP_DUPLICATE_ALIASES)) {
    const aliasIndexes = byGroupId.get(aliasGroupId);
    const canonicalIndexes = byGroupId.get(rule.canonicalGroupId);
    if (!aliasIndexes || !canonicalIndexes) continue;
    for (const aliasIndex of aliasIndexes) {
      for (const canonicalIndex of canonicalIndexes) {
        const ra = find(aliasIndex);
        const rb = find(canonicalIndex);
        if (ra !== rb) union(rb, ra);
        addReason(aliasIndex, rule.reason, rule.confidence);
        addReason(canonicalIndex, rule.reason, rule.confidence);
      }
    }
  }

  // 2) Shared source image stem across rows (forMatching strips Copy/angle/size noise).
  const byImageKey = new Map<string, number>();
  prepared.forEach((product, index) => {
    for (const url of collectProductImages(product)) {
      const key = normalizeImageKey(url, true);
      if (!key) continue;
      const existing = byImageKey.get(key);
      if (existing === undefined) {
        byImageKey.set(key, index);
      } else if (existing !== index) {
        const existingProduct = prepared[existing];
        const existingColors = colorSignature(getIdentityName(existingProduct));
        const currentColors = colorSignature(getIdentityName(product));
        const colorConflict = existingColors.length > 0 && currentColors.length > 0
          && !existingColors.some((color) => currentColors.includes(color));
        if (!colorConflict) {
          union(existing, index);
          addReason(index, `Shared source image "${key}" with another catalog row.`, 0.95);
          addReason(existing, `Shared source image "${key}" with another catalog row.`, 0.95);
        }
      }
    }
  });

  // 3) Identical cleaned name + category + compatible color.
  const byName = new Map<string, number>();
  prepared.forEach((product, index) => {
    const identity = nameIdentity(getIdentityName(product));
    if (!identity) return;
    const key = `${String(product.category || '').toLowerCase()}::${identity}`;
    const existing = byName.get(key);
    if (existing === undefined) {
      byName.set(key, index);
      return;
    }
    const existingProduct = prepared[existing];
    const existingColors = colorSignature(getIdentityName(existingProduct));
    const currentColors = colorSignature(getIdentityName(product));
    const colorConflict = existingColors.length > 0 && currentColors.length > 0
      && !existingColors.some((color) => currentColors.includes(color));
    if (!colorConflict) {
      union(existing, index);
      addReason(index, 'Identical cleaned product name, category and color.', 0.9);
      addReason(existing, 'Identical cleaned product name, category and color.', 0.9);
    }
  });

  // Build groups.
  const groups = new Map<number, number[]>();
  prepared.forEach((_, index) => {
    const root = find(index);
    const list = groups.get(root) || [];
    list.push(index);
    groups.set(root, list);
  });

  const merges: DedupMergeEntry[] = [];
  const output: CatalogProduct[] = [];

  prepared.forEach((product, index) => {
    const root = find(index);
    const members = groups.get(root) || [index];
    const ranked = members
      .map((memberIndex) => ({ product: prepared[memberIndex], index: memberIndex }))
      .sort(betterCanonical);
    const canonicalEntry = ranked[0];
    if (canonicalEntry.index !== index) {
      // Merge handled when the canonical row is visited.
      return;
    }

    const canonical = { ...canonicalEntry.product };
    const others = ranked.slice(1);
    const canonicalImages = collectProductImages(canonical);
    const mergedImages = [...canonicalImages];
    const addedImages: string[] = [];

    for (const other of others) {
      for (const url of collectProductImages(other.product)) {
        const exists = mergedImages.some((existing) => normalizeImageKey(existing, false) === normalizeImageKey(url, false));
        if (!exists) {
          mergedImages.push(url);
          addedImages.push(url);
        }
      }
    }

    const merged: CatalogProduct = {
      ...canonical,
      images: mergedImages,
      image_urls: mergedImages,
      image: mergedImages[0] || canonical.image || '',
      image_url: mergedImages[0] || canonical.image_url || '',
      imageUrl: mergedImages[0] || canonical.imageUrl || '',
      thumbnail: mergedImages[0] || canonical.thumbnail || '',
      gallery: mergedImages
    };

    // Price safety: never invent a price. Keep canonical valid price; if it is
    // missing, reuse a valid price already present on a merged duplicate row.
    let price = Number(canonical.price);
    if (!(Number.isFinite(price) && price > 0)) {
      const validMergedPrice = others
        .map((other) => Number(other.product.price))
        .find((value) => Number.isFinite(value) && value > 0);
      if (validMergedPrice) price = validMergedPrice;
    }
    if (Number.isFinite(price)) merged.price = price;
    if (flagZeroPrice) merged.price_needs_review = !(Number(merged.price) > 0);

    if (others.length > 0) {
      const canonicalGroupId = resolveCanonicalGroupId(getProductGroupId(canonical));
      const mergedIds = others.map((other) => String(other.product.id));
      const mergedFriendlyIds = others
        .map((other) => String(other.product.friendly_id || ''))
        .filter(Boolean);
      const mergedGroups = others
        .map((other) => getProductGroupId(other.product))
        .filter((value): value is string => !!value);
      const reasons = Array.from(new Set(
        ranked.flatMap((member) => mergeReasons.get(member.index) || [])
      ));
      const confidenceScore = Math.max(
        0,
        ...ranked.map((member) => mergeConfidence.get(member.index) || 0)
      );

      merged.merged_product_ids = mergedIds;
      merged.merged_from_groups = mergedGroups;
      if (canonicalGroupId) {
        merged.group_id = canonicalGroupId;
        merged.product_group_id = canonicalGroupId;
      }

      merges.push({
        canonicalId: String(merged.id),
        canonicalFriendlyId: merged.friendly_id,
        canonicalGroupId: canonicalGroupId || getProductGroupId(merged),
        keptSlug: String((merged as any).seoSlug || (merged as any).slug || merged.id),
        canonicalName: getIdentityName(merged),
        mergedIds,
        mergedFriendlyIds,
        mergedGroups,
        mergedImages,
        addedImages,
        confidenceScore: Number(confidenceScore.toFixed(2)),
        reasons
      });
    } else if (getProductGroupId(merged)) {
      const canonicalGroupId = resolveCanonicalGroupId(getProductGroupId(merged));
      if (canonicalGroupId) merged.product_group_id = canonicalGroupId;
    }

    output.push(enrich ? applyCatalogCopy(merged) : merged);
  });

  return {
    products: output,
    merges,
    imageDedup,
    removedCardCount: merges.reduce((total, entry) => total + entry.mergedIds.length, 0),
    duplicateImageCount: imageDedup.reduce((total, entry) => total + entry.removedImages.length, 0)
  };
}

export function deduplicateCatalog(products: CatalogProduct[]): CatalogProduct[] {
  return deduplicateCatalogProducts(products).products;
}
