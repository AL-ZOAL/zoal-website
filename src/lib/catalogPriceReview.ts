export interface PriceReviewCandidate {
  price?: number | string | null;
  salePrice?: number | string | null;
  price_needs_review?: boolean;
  status?: string | null;
}

/** True when a product has no positive SAR price and needs admin price review. */
export function needsPriceReview(product: PriceReviewCandidate | null | undefined): boolean {
  if (!product) return false;
  const price = Number(product.price);
  return product.price_needs_review === true || !Number.isFinite(price) || price <= 0;
}

/** True when a product can be published with its price. */
export function hasValidPublishPrice(price: number | string | null | undefined): boolean {
  const value = Number(price);
  return Number.isFinite(value) && value > 0;
}
