import type { Product } from '../types';

export type ProductLanguage = 'en' | 'ar';

/**
 * Resolve a product title without silently displaying English content in Arabic mode.
 * Returns an empty string when the requested language has no title.
 */
export function getLocalizedProductName(
  product: Partial<Product> | null | undefined,
  language: ProductLanguage
): string {
  if (!product) return '';
  const candidates = language === 'ar'
    ? [product.title_ar, product.titleAr, product.nameAr, product.name_ar]
    : [product.nameEn, product.name_en, product.name];
  return candidates.find((value): value is string => typeof value === 'string' && value.trim().length > 0)?.trim() || '';
}

/** Resolve only a description authored for the requested language. */
export function getLocalizedProductDescription(
  product: Partial<Product> | null | undefined,
  language: ProductLanguage
): string {
  if (!product) return '';
  const candidates = language === 'ar'
    ? [product.description_ar, product.descriptionAr, product.short_description_ar, product.shortDescriptionAr]
    : [product.shortDescription, product.subDescription, product.description];
  return candidates.find((value): value is string => typeof value === 'string' && value.trim().length > 0)?.trim() || '';
}
