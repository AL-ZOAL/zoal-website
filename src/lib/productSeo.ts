import { isProductRecordPublic } from './productVisibility';

/**
 * Product schema and sitemap helpers. A product is eligible only when its
 * price is real (> 0) and its media is verified (not hidden or pending review).
 * Missing prices, 0.00 SAR records and mixed/pending-review photos stay out of
 * offers, structured data item lists and sitemaps.
 */

const APPROVED_REVIEW_STATES = new Set([
  '',
  'approved',
  'verified',
  'reviewed',
  'published',
  'ok',
  'pass',
  'passed',
  'complete',
  'completed',
  'split_single_product'
]);

const APPROVED_MEDIA_STATES = new Set([
  '',
  'uploaded',
  'uploaded_public_urls',
  'approved',
  'verified',
  'ready',
  'public'
]);

function normalizeState(value: unknown): string {
  return String(value ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
}

function parseList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if ((trimmed.startsWith('[') && trimmed.endsWith(']')) || (trimmed.startsWith('{') && trimmed.endsWith('}'))) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
      } catch {
        // Fall through to a single URL string.
      }
    }
    return [trimmed];
  }
  return [];
}

export function normalizeProductImageUrl(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  return raw
    .replace(/&#x2F;|&#47;/gi, '/')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

/** Collect real product image URLs from the supported catalog fields. */
export function getProductImageUrls(product: any): string[] {
  if (!product) return [];
  const candidates = [
    ...parseList(product.images),
    ...parseList(product.image_urls),
    ...parseList(product.image_gallery),
    ...parseList(product.gallery),
    ...parseList(product.image),
    ...parseList(product.imageUrl),
    ...parseList(product.thumbnail),
    ...parseList(product.seoOpenGraphImage)
  ];
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const candidate of candidates) {
    const normalized = normalizeProductImageUrl(candidate);
    if (!normalized || normalized.startsWith('data:') || !/^https?:\/\//i.test(normalized)) continue;
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    urls.push(normalized);
  }
  return urls;
}

export function getVerifiedProductPrice(product: any, rowPrice?: unknown): number {
  if (!product) return 0;
  const candidates = [product.salePrice, product.price, rowPrice]
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0);
  return candidates.length > 0 ? candidates[0] : 0;
}

/** True only when no review/media flag marks the product photos as hidden or pending. */
export function isProductMediaApproved(product: any): boolean {
  if (!product) return false;
  if (product.hidden_until_review === true || product.hidden_until_review === 'true') return false;
  if (product.media_hidden === true || product.imagesHidden === true) return false;
  const reviewState = normalizeState(product.review_status || product.reviewStatus || product.media_review_status);
  if (!APPROVED_REVIEW_STATES.has(reviewState)) return false;
  const imageState = normalizeState(product.image_url_state || product.imageState);
  if (!APPROVED_MEDIA_STATES.has(imageState)) return false;
  const uploadState = normalizeState(product.upload_state || product.uploadState);
  if (uploadState && !APPROVED_MEDIA_STATES.has(uploadState)) return false;
  const visibility = normalizeState(product.public_visibility || product.media_visibility);
  if (visibility && visibility !== 'public' && visibility !== 'visible' && visibility !== 'visible_with_review_flag') return false;
  return getProductImageUrls(product).length > 0;
}

/** Product page and sitemap indexing gate: verified price plus approved media. */
export function isProductSeoIndexable(product: any, rowPrice?: unknown): boolean {
  if (!product) return false;
  if (!isProductRecordPublic(product)) return false;
  return getVerifiedProductPrice(product, rowPrice) > 0 && isProductMediaApproved(product);
}
