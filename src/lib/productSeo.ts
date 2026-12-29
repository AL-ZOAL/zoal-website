// Product SEO eligibility helpers.
// Pure functions: no side effects, no React, no DB access.

type ProductSeoRecord = {
  status?: string | null;
  published?: boolean | null;
  is_active?: boolean | null;
  isActive?: boolean | null;
  visibility?: string | null;
  public_visibility?: string | null;
  publicVisibility?: string | null;
  review_status?: string | null;
  reviewStatus?: string | null;
  image_url_state?: string | null;
  imageUrlState?: string | null;
  upload_state?: string | null;
  uploadState?: string | null;
  hidden_until_review?: boolean | null;
  hiddenUntilReview?: boolean | null;
  media_hidden?: boolean | null;
  mediaHidden?: boolean | null;
  price?: number | null;
  salePrice?: number | null;
  sale_price?: number | null;
  images?: unknown[] | null;
  image_urls?: unknown[] | null;
  imageUrls?: unknown[] | null;
  media?: { images?: unknown[] | null } | null;
};

const PUBLIC_STATUSES = new Set(['', 'active', 'published', 'publish', 'live', 'enabled']);
const NON_PUBLIC_STATUSES = new Set(['draft', 'inactive', 'archived', 'deleted', 'hidden', 'disabled', 'pending']);
const APPROVED_REVIEW_STATES = new Set(['', 'approved', 'published', 'live', 'ok']);
const APPROVED_MEDIA_STATES = new Set(['', 'approved', 'published', 'live', 'ok', 'ready']);
const APPROVED_VISIBILITY_STATES = new Set(['', 'public', 'visible', 'live']);

function normalizeState(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim().toLowerCase();
}

function toBool(value: unknown): boolean {
  if (value === true) return true;
  if (value === false || value === null || value === undefined) return false;
  const s = String(value).trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'yes';
}

export function getVerifiedProductPrice(
  product: ProductSeoRecord | null | undefined,
  rowPrice?: number | null
): number {
  if (!product) {
    const n = Number(rowPrice);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }
  const candidates = [product.salePrice, product.sale_price, product.price, rowPrice];
  for (const c of candidates) {
    const n = Number(c);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
}

export function getProductImageUrls(product: ProductSeoRecord | null | undefined): string[] {
  if (!product) return [];
  const raw = product.image_urls ?? product.imageUrls ?? product.images ?? product.media?.images ?? [];
  if (!Array.isArray(raw)) return [];
  return raw
    .map((v) => (typeof v === 'string' ? v : (v && typeof v === 'object' && 'url' in v ? String((v as any).url) : '')))
    .filter((v) => v.trim() !== '' && /^https?:\/\//i.test(v.trim()));
}

export function isProductRecordPublic(product: ProductSeoRecord | null | undefined): boolean {
  if (!product) return false;
  const status = normalizeState(product.status);
  if (NON_PUBLIC_STATUSES.has(status)) return false;
  if (!PUBLIC_STATUSES.has(status) && status !== '') return false;
  if (product.published === false) return false;
  if (product.is_active === false || product.isActive === false) return false;
  const visibility = normalizeState(product.public_visibility ?? product.publicVisibility ?? product.visibility);
  if (!APPROVED_VISIBILITY_STATES.has(visibility)) return false;
  return true;
}

export function isProductMediaApproved(product: ProductSeoRecord | null | undefined): boolean {
  if (!product) return false;
  if (toBool(product.hidden_until_review ?? product.hiddenUntilReview)) return false;
  if (toBool(product.media_hidden ?? product.mediaHidden)) return false;
  const reviewStatus = normalizeState(product.review_status ?? product.reviewStatus);
  if (!APPROVED_REVIEW_STATES.has(reviewStatus)) return false;
  const imageUrlState = normalizeState(product.image_url_state ?? product.imageUrlState);
  if (!APPROVED_MEDIA_STATES.has(imageUrlState)) return false;
  const uploadState = normalizeState(product.upload_state ?? product.uploadState);
  if (uploadState !== '' && !APPROVED_MEDIA_STATES.has(uploadState)) return false;
  const publicVisibility = normalizeState(product.public_visibility ?? product.publicVisibility);
  if (publicVisibility !== '' && !APPROVED_VISIBILITY_STATES.has(publicVisibility)) return false;
  return getProductImageUrls(product).length > 0;
}

export function isProductSeoIndexable(
  product: ProductSeoRecord | null | undefined,
  rowPrice?: number | null
): boolean {
  if (!product) return false;
  if (!isProductRecordPublic(product)) return false;
  return getVerifiedProductPrice(product, rowPrice) > 0 && isProductMediaApproved(product);
}
