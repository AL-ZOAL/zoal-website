/** Pure product-name localization shared by storefront and unit tests. */
export function getLocalizedProductName(product: any, language: 'en' | 'ar'): string {
  if (!product) return language === 'ar' ? 'الاسم غير متوفر بالعربية' : '';
  if (language === 'ar') {
    const arabic = [product.title_ar, product.titleAr, product.nameAr, product.name_ar]
      .find((value) => typeof value === 'string' && value.trim());
    return arabic ? arabic.trim() : 'الاسم غير متوفر بالعربية';
  }
  const english = [product.nameEn, product.name_en, product.name]
    .find((value) => typeof value === 'string' && value.trim());
  return english ? english.trim() : '';
}
